import { createHmac, timingSafeEqual } from "crypto";
import type { Pool } from "pg";
import { getPool } from "./pg";
import { assurerSchema } from "./schema";
import { CONSOMMEES, DEBUT_SEMAINE, poolPremium } from "./premium";
import { QUOTA_GRATUIT_SEMAINE } from "./premium-config";
import { siteUrl } from "./site-url";
import {
  envoyerPremiumTermine,
  envoyerRappelExpiration,
  envoyerRelanceEssentielEpuise,
  envoyerRelancePromo,
  envoyerRelanceQuota,
} from "./mails-offres";

// Relances par email, lancées une fois par jour (cron Vercel) :
// - service : Premium qui expire dans 3 jours ou moins, puis Premium terminé ;
// - commercial (désinscription possible) : utilisateurs gratuits qui ont
//   épuisé leur quota de la semaine (1 fois/mois) ; abonnés Essentiel qui ont
//   utilisé toutes leurs adaptations ; utilisateurs gratuits actifs (1 fois/mois).
// Chaque relance n'est envoyée qu'une fois (table relances_envoyees, clé
// unique) et jamais plus d'un email commercial par semaine et par personne.

const SCHEMA = [
  "ALTER TABLE etudiants ADD COLUMN IF NOT EXISTS relances_ok BOOLEAN NOT NULL DEFAULT TRUE",
  `CREATE TABLE IF NOT EXISTS relances_envoyees (
      etudiant_id UUID NOT NULL REFERENCES etudiants(id) ON DELETE CASCADE,
      cle TEXT NOT NULL,
      commerciale BOOLEAN NOT NULL DEFAULT FALSE,
      envoyee_le TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (etudiant_id, cle)
   )`,
  "CREATE INDEX IF NOT EXISTS relances_envoyees_date_idx ON relances_envoyees (etudiant_id, envoyee_le DESC)",
];

async function pool(): Promise<Pool> {
  const p = getPool();
  if (!p) throw new Error("Base de données indisponible");
  await poolPremium();
  await assurerSchema(p, "relances", SCHEMA);
  return p;
}

// --- Lien de désinscription signé ---------------------------------------------

function secret(): string {
  return process.env.RELANCES_SECRET || process.env.CRON_SECRET || process.env.ADMIN_PASSWORD || "";
}

function signature(etudiantId: string): string {
  return createHmac("sha256", secret()).update(`relances:${etudiantId}`).digest("base64url").slice(0, 32);
}

export function lienDesinscription(etudiantId: string): string {
  return `${siteUrl}/desinscription-relances?e=${etudiantId}&t=${signature(etudiantId)}`;
}

export async function desinscrireRelances(etudiantId: string, jeton: string): Promise<boolean> {
  if (!secret() || !/^[0-9a-f-]{36}$/i.test(etudiantId)) return false;
  const attendu = Buffer.from(signature(etudiantId));
  const recu = Buffer.from(jeton);
  if (attendu.length !== recu.length || !timingSafeEqual(attendu, recu)) return false;
  const p = await pool();
  await p.query("UPDATE etudiants SET relances_ok = FALSE WHERE id = $1", [etudiantId]);
  return true;
}

/** Message écrit à la main depuis l'admin : noté comme un envoi commercial,
 * pour que les relances automatiques respectent le même délai de 7 jours. */
export async function noterMessageManuel(etudiantId: string): Promise<void> {
  const p = await pool();
  await p.query("INSERT INTO relances_envoyees (etudiant_id, cle, commerciale) VALUES ($1, $2, TRUE) ON CONFLICT DO NOTHING", [
    etudiantId,
    `manuel:${new Date().toISOString()}`,
  ]);
}

/** Empêche le mail « Premium terminé » après un retrait manuel par l'admin. */
export async function marquerFinSansEmail(etudiantId: string): Promise<void> {
  const p = await pool();
  await p.query(
    `INSERT INTO relances_envoyees (etudiant_id, cle)
     SELECT id, 'fin:' || to_char(premium_jusqua AT TIME ZONE 'Africa/Casablanca', 'YYYY-MM-DD') FROM etudiants WHERE id = $1
     ON CONFLICT DO NOTHING`,
    [etudiantId]
  );
}

// --- Exécution quotidienne -------------------------------------------------------

type Cible = { id: string; email: string; cle: string; jusqua?: Date };

const MOIS = "to_char(now() AT TIME ZONE 'Africa/Casablanca', 'YYYY-MM')";
const JOUR_FIN = "to_char(e.premium_jusqua AT TIME ZONE 'Africa/Casablanca', 'YYYY-MM-DD')";
const PAS_ENVOYEE = (cle: string) =>
  `NOT EXISTS (SELECT 1 FROM relances_envoyees r WHERE r.etudiant_id = e.id AND r.cle = ${cle})`;
// Au plus un email commercial par semaine, et aucun dans les 3 jours qui
// suivent un autre email (ex. « Premium terminé » envoyé le même jour).
const PAS_DE_COMMERCIAL_RECENT = `NOT EXISTS (SELECT 1 FROM relances_envoyees r
  WHERE r.etudiant_id = e.id AND r.envoyee_le > now() - CASE WHEN r.commerciale THEN interval '7 days' ELSE interval '3 days' END)`;

/** Tests uniquement : limite les relances aux emails correspondant à ce motif
 * SQL LIKE (ex. « %@exemple-test.ma »), pour ne jamais marquer de vrais
 * étudiants comme relancés depuis un environnement de test. */
function restriction(): string {
  const m = process.env.RELANCES_RESTREINDRE;
  return m ? ` AND e.email LIKE '${m.replace(/'/g, "''")}'` : "";
}

export type BilanRelances = {
  expiration: number;
  termine: number;
  quota: number;
  essentiel: number;
  promo: number;
  echecs: number;
};

export async function executerRelances(max = 150): Promise<BilanRelances> {
  const p = await pool();
  const bilan: BilanRelances = { expiration: 0, termine: 0, quota: 0, essentiel: 0, promo: 0, echecs: 0 };
  let restant = max;

  /** Réserve la relance (clé unique) PUIS envoie ; annule la réservation si l'envoi échoue. */
  async function traiter(cibles: Cible[], commerciale: boolean, envoi: (c: Cible) => Promise<void>, compteur: keyof BilanRelances) {
    for (const c of cibles) {
      if (restant <= 0) return;
      const r = await p.query(
        "INSERT INTO relances_envoyees (etudiant_id, cle, commerciale) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
        [c.id, c.cle, commerciale]
      );
      if (!r.rowCount) continue; // déjà envoyée (exécution concurrente)
      restant--;
      try {
        await envoi(c);
        bilan[compteur]++;
      } catch (e) {
        bilan.echecs++;
        console.error(`[relances] ${c.cle} -> échec:`, e instanceof Error ? e.message : e);
        await p.query("DELETE FROM relances_envoyees WHERE etudiant_id = $1 AND cle = $2", [c.id, c.cle]);
      }
    }
  }

  // 1. Premium qui expire dans 3 jours ou moins.
  const exp = await p.query<Cible>(
    `SELECT e.id, e.email, 'exp:' || ${JOUR_FIN} AS cle, e.premium_jusqua AS jusqua FROM etudiants e
     WHERE e.premium_jusqua > now() AND e.premium_jusqua <= now() + interval '3 days'
       AND ${PAS_ENVOYEE(`'exp:' || ${JOUR_FIN}`)}${restriction()}
     LIMIT $1`,
    [restant]
  );
  await traiter(
    exp.rows,
    false,
    (c) => {
      const jusqua = new Date(c.jusqua as Date);
      const jours = Math.max(1, Math.ceil((jusqua.getTime() - Date.now()) / 86_400_000));
      return envoyerRappelExpiration(c.email, jusqua.toISOString(), jours);
    },
    "expiration"
  );

  // 2. Premium terminé depuis moins de 2 jours.
  const fin = await p.query<Cible>(
    `SELECT e.id, e.email, 'fin:' || ${JOUR_FIN} AS cle FROM etudiants e
     WHERE e.premium_jusqua <= now() AND e.premium_jusqua > now() - interval '2 days'
       AND ${PAS_ENVOYEE(`'fin:' || ${JOUR_FIN}`)}${restriction()}
     LIMIT $1`,
    [restant]
  );
  await traiter(fin.rows, false, (c) => envoyerPremiumTermine(c.email), "termine");

  // 3. Gratuits ayant épuisé leur quota de la semaine (au plus une fois par mois).
  const quota = await p.query<Cible>(
    `SELECT e.id, e.email, 'quota:' || ${MOIS} AS cle FROM etudiants e
     WHERE e.email_verifie AND e.relances_ok AND (e.premium_jusqua IS NULL OR e.premium_jusqua <= now())
       AND (${CONSOMMEES("gratuit", DEBUT_SEMAINE)}) >= ${QUOTA_GRATUIT_SEMAINE}
       AND ${PAS_ENVOYEE(`'quota:' || ${MOIS}`)} AND ${PAS_DE_COMMERCIAL_RECENT}${restriction()}
     LIMIT $1`,
    [restant]
  );
  await traiter(quota.rows, true, (c) => envoyerRelanceQuota(c.email, lienDesinscription(c.id)), "quota");

  // 4. Abonnés Essentiel ayant utilisé toutes leurs adaptations (une fois par
  //    période : la clé change si l'abonnement est renouvelé).
  const ess = await p.query<Cible>(
    `SELECT e.id, e.email, e.premium_jusqua AS jusqua,
            'ess:' || to_char(e.premium_debut, 'YYYYMMDDHH24MISS') || ':' || e.premium_quota AS cle
     FROM etudiants e
     WHERE e.relances_ok AND e.premium_jusqua > now() + interval '3 days' AND e.premium_formule = 'essentiel'
       AND (${CONSOMMEES("pack", "e.premium_debut")}) >= e.premium_quota
       AND ${PAS_ENVOYEE(`'ess:' || to_char(e.premium_debut, 'YYYYMMDDHH24MISS') || ':' || e.premium_quota`)}
       AND ${PAS_DE_COMMERCIAL_RECENT}${restriction()}
     LIMIT $1`,
    [restant]
  );
  await traiter(
    ess.rows,
    true,
    (c) => envoyerRelanceEssentielEpuise(c.email, new Date(c.jusqua as Date).toISOString(), lienDesinscription(c.id)),
    "essentiel"
  );

  // 5. Gratuits qui ont déjà adapté au moins un CV (la première adaptation
  // terminée depuis plus d'un jour), une fois par mois. Proposer le payant
  // avant que l'étudiant ait vu l'outil fonctionner décourageait : en
  // décembre 2026, 4 inscrits l'avaient reçu sans avoir rien adapté.
  const promo = await p.query<Cible>(
    `SELECT e.id, e.email, 'promo:' || ${MOIS} AS cle FROM etudiants e
     WHERE e.email_verifie AND e.relances_ok AND (e.premium_jusqua IS NULL OR e.premium_jusqua <= now())
       AND EXISTS (SELECT 1 FROM cv_documents d WHERE d.etudiant_id = e.id AND d.type = 'adapte'
                   AND d.statut = 'termine' AND d.cree_le < now() - interval '1 day')
       AND ${PAS_ENVOYEE(`'promo:' || ${MOIS}`)} AND ${PAS_ENVOYEE(`'quota:' || ${MOIS}`)}
       AND ${PAS_DE_COMMERCIAL_RECENT}${restriction()}
     ORDER BY e.derniere_connexion DESC NULLS LAST
     LIMIT $1`,
    [restant]
  );
  await traiter(promo.rows, true, (c) => envoyerRelancePromo(c.email, lienDesinscription(c.id)), "promo");

  return bilan;
}
