import type { Pool, PoolClient } from "pg";
import { getPool } from "./pg";
import { assurerSchema } from "./schema";
import { ensureSchemaEtudiants } from "./etudiants";
import { DUREE_JOURS, FORMULES, QUOTA_GRATUIT_SEMAINE, type Formule, type StatutPremium } from "./premium-config";

// Abonnements : 3 adaptations gratuites par semaine ; Essentiel (30
// adaptations sur 30 jours) ou Illimité (30 jours), avec lettres de
// motivation, sans renouvellement automatique. L'étudiant écrit sur WhatsApp et paie ; l'administrateur
// active l'accès depuis l'admin. La table `paiements` garde l'historique
// des activations (et le chiffre d'affaires).

const SCHEMA = [
  "ALTER TABLE etudiants ADD COLUMN IF NOT EXISTS premium_jusqua TIMESTAMPTZ",
  // Formule de l'abonnement en cours (NULL = ancien Pack, traité comme Illimité),
  // nombre d'adaptations incluses (NULL = illimité) et début du décompte.
  "ALTER TABLE etudiants ADD COLUMN IF NOT EXISTS premium_formule TEXT",
  "ALTER TABLE etudiants ADD COLUMN IF NOT EXISTS premium_quota INTEGER",
  "ALTER TABLE etudiants ADD COLUMN IF NOT EXISTS premium_debut TIMESTAMPTZ",
  `CREATE TABLE IF NOT EXISTS paiements (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      etudiant_id UUID NOT NULL REFERENCES etudiants(id) ON DELETE CASCADE,
      montant INTEGER NOT NULL,
      moyen TEXT NOT NULL,
      reference TEXT NOT NULL,
      note TEXT,
      statut TEXT NOT NULL DEFAULT 'en_attente' CHECK (statut IN ('en_attente', 'valide', 'refuse')),
      motif_refus TEXT,
      cree_le TIMESTAMPTZ NOT NULL DEFAULT now(),
      traite_le TIMESTAMPTZ
   )`,
  "CREATE INDEX IF NOT EXISTS paiements_statut_idx ON paiements (statut, cree_le DESC)",
  "CREATE INDEX IF NOT EXISTS paiements_etudiant_idx ON paiements (etudiant_id, cree_le DESC)",
  // Registre des adaptations consommées, et sur quel quota. Volontairement
  // SANS lien vers cv_documents : supprimer un CV ne rend pas le crédit.
  // Une adaptation en erreur n'est pas comptée (tant que le CV existe).
  `CREATE TABLE IF NOT EXISTS quota_adaptations (
      document_id UUID PRIMARY KEY,
      etudiant_id UUID NOT NULL REFERENCES etudiants(id) ON DELETE CASCADE,
      source TEXT NOT NULL CHECK (source IN ('gratuit', 'pack', 'illimite')),
      cree_le TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  "CREATE INDEX IF NOT EXISTS quota_adaptations_idx ON quota_adaptations (etudiant_id, source, cree_le DESC)",
  // Reprise des adaptations existantes (comptées sur le quota gratuit).
  `INSERT INTO quota_adaptations (document_id, etudiant_id, source, cree_le)
   SELECT id, etudiant_id, 'gratuit', cree_le FROM cv_documents WHERE type = 'adapte'
   ON CONFLICT DO NOTHING`,
];

export async function poolPremium(): Promise<Pool> {
  const p = getPool();
  if (!p) throw new Error("Base de données indisponible");
  await ensureSchemaEtudiants(p);
  await assurerSchema(p, "premium", SCHEMA);
  return p;
}

/** Début du mois en cours, heure du Maroc (SQL). */
export const DEBUT_MOIS = "(date_trunc('month', now() AT TIME ZONE 'Africa/Casablanca') AT TIME ZONE 'Africa/Casablanca')";

/** Début de la semaine en cours (lundi 0 h, heure du Maroc), en SQL. */
export const DEBUT_SEMAINE =
  "(date_trunc('week', now() AT TIME ZONE 'Africa/Casablanca') AT TIME ZONE 'Africa/Casablanca')";

const ADAPTATIONS = `SELECT count(*) FROM cv_documents d
  WHERE d.etudiant_id = e.id AND d.type = 'adapte' AND d.statut <> 'erreur'`;

export type SourceQuota = "gratuit" | "pack" | "illimite";

/** Adaptations consommées sur un quota (SQL, `e` = étudiant). Celles dont
 * le traitement a échoué ne comptent pas. */
export const CONSOMMEES = (source: SourceQuota, depuis: string) => `SELECT count(*) FROM quota_adaptations a
  WHERE a.etudiant_id = e.id AND a.source = '${source}' AND a.cree_le >= ${depuis}
    AND NOT EXISTS (SELECT 1 FROM cv_documents d WHERE d.id = a.document_id AND d.statut = 'erreur')`;

/** Statut à partir d'une connexion (utilisable dans une transaction). */
export async function statutPremiumAvec(
  c: Pool | PoolClient,
  etudiantId: string
): Promise<StatutPremium & { source: SourceQuota | null }> {
  const { rows } = await c.query<{
    jusqua: Date | null;
    formule: string;
    quota: number | null;
    semaine: string;
    pack: string;
  }>(
    `SELECT CASE WHEN e.premium_jusqua > now() THEN e.premium_jusqua END AS jusqua,
            COALESCE(e.premium_formule, 'illimite') AS formule, e.premium_quota AS quota,
            (${CONSOMMEES("gratuit", DEBUT_SEMAINE)}) AS semaine,
            (${CONSOMMEES("pack", "COALESCE(e.premium_debut, '-infinity'::timestamptz)")}) AS pack
     FROM etudiants e WHERE e.id = $1`,
    [etudiantId]
  );
  const r = rows[0];
  const jusqua = r?.jusqua ?? null;
  const formule: Formule | null = jusqua ? (r.formule === "essentiel" ? "essentiel" : "illimite") : null;
  const utiliseesSemaine = Number(r?.semaine ?? 0);
  const restantesSemaine = Math.max(0, QUOTA_GRATUIT_SEMAINE - utiliseesSemaine);
  const packRestantes =
    formule === "essentiel" ? Math.max(0, (r.quota ?? FORMULES.essentiel.adaptations ?? 0) - Number(r.pack)) : null;
  // Ordre de consommation : Illimité, puis adaptations du pack Essentiel,
  // puis quota gratuit de la semaine (toujours disponible en dernier recours).
  const source: SourceQuota | null =
    formule === "illimite" ? "illimite" : (packRestantes ?? 0) > 0 ? "pack" : restantesSemaine > 0 ? "gratuit" : null;
  return {
    source,
    premium: formule !== null,
    formule,
    jusqua: jusqua ? new Date(jusqua).toISOString() : null,
    packRestantes,
    utiliseesSemaine,
    restantesSemaine,
    peutAdapter: source !== null,
  };
}

export async function statutPremium(etudiantId: string): Promise<StatutPremium> {
  return statutPremiumAvec(await poolPremium(), etudiantId);
}

/** À appeler une fois au démarrage d'une route qui utilise le Pack. */
export async function preparerPremium(): Promise<void> {
  await poolPremium();
}

// --- Administration ----------------------------------------------------------

export type EtudiantAdmin = {
  id: string;
  email: string;
  nom: string | null;
  cree_le: string;
  premium_jusqua: string | null;
  formule: Formule | null;
  /** Essentiel : adaptations restantes sur l'abonnement. */
  pack_restantes: number | null;
  adaptations_semaine: number;
  adaptations_total: number;
};

const SELECT_ETUDIANT_ADMIN = `
  SELECT e.id, e.email, e.nom, e.cree_le, e.premium_jusqua,
         CASE WHEN e.premium_jusqua > now() THEN COALESCE(e.premium_formule, 'illimite') END AS formule,
         CASE WHEN e.premium_jusqua > now() AND e.premium_formule = 'essentiel'
              THEN GREATEST(0, e.premium_quota - (${CONSOMMEES("pack", "e.premium_debut")}))::int END AS pack_restantes,
         (${ADAPTATIONS} AND d.cree_le >= ${DEBUT_SEMAINE})::int AS adaptations_semaine,
         (${ADAPTATIONS})::int AS adaptations_total
  FROM etudiants e`;

/** Recherche par email (partiel) ; sans recherche : derniers inscrits. */
export async function rechercherEtudiants(q: string): Promise<EtudiantAdmin[]> {
  const p = await poolPremium();
  const motif = q.trim().toLowerCase();
  const { rows } = motif
    ? await p.query<EtudiantAdmin>(
        `${SELECT_ETUDIANT_ADMIN} WHERE e.email_verifie AND e.email LIKE $1 ORDER BY e.cree_le DESC LIMIT 30`,
        [`%${motif.replace(/[%_\\]/g, (c) => `\\${c}`)}%`]
      )
    : await p.query<EtudiantAdmin>(`${SELECT_ETUDIANT_ADMIN} WHERE e.email_verifie ORDER BY e.cree_le DESC LIMIT 30`);
  return rows;
}

export async function listerPremiumActifs(): Promise<EtudiantAdmin[]> {
  const p = await poolPremium();
  const { rows } = await p.query<EtudiantAdmin>(
    `${SELECT_ETUDIANT_ADMIN} WHERE e.premium_jusqua > now() ORDER BY e.premium_jusqua ASC LIMIT 300`
  );
  return rows;
}

export type StatsPremium = {
  essentiel: number;
  illimite: number;
  inscrits: number;
  encaisseMois: number;
  encaisseTotal: number;
};

export async function statsPremium(): Promise<StatsPremium> {
  const p = await poolPremium();
  const { rows } = await p.query<{ essentiel: string; illimite: string; inscrits: string; mois: string; total: string }>(
    `SELECT (SELECT count(*) FROM etudiants WHERE premium_jusqua > now() AND premium_formule = 'essentiel') AS essentiel,
            (SELECT count(*) FROM etudiants WHERE premium_jusqua > now()
               AND COALESCE(premium_formule, 'illimite') = 'illimite') AS illimite,
            (SELECT count(*) FROM etudiants WHERE email_verifie) AS inscrits,
            (SELECT COALESCE(sum(montant), 0) FROM paiements
              WHERE statut = 'valide' AND traite_le >= ${DEBUT_MOIS}) AS mois,
            (SELECT COALESCE(sum(montant), 0) FROM paiements WHERE statut = 'valide') AS total`
  );
  const r = rows[0];
  return {
    essentiel: Number(r.essentiel),
    illimite: Number(r.illimite),
    inscrits: Number(r.inscrits),
    encaisseMois: Number(r.mois),
    encaisseTotal: Number(r.total),
  };
}

/** Active ou renouvelle un abonnement de 30 jours et l'enregistre dans
 * l'historique des paiements :
 * - même formule encore active : +30 jours (Essentiel : +30 adaptations,
 *   les adaptations restantes sont conservées) ;
 * - Essentiel actif -> Illimité : +30 jours après la fin actuelle ;
 * - sinon (aucun abonnement, ou Illimité -> Essentiel) : 30 jours à partir
 *   d'aujourd'hui. */
export async function accorderPremium(
  etudiantId: string,
  formule: Formule,
  note: string
): Promise<{ email: string; jusqua: string } | null> {
  const p = await poolPremium();
  const client = await p.connect();
  const meme = "premium_jusqua > now() AND COALESCE(premium_formule, 'illimite') = $2";
  try {
    await client.query("BEGIN");
    const e = await client.query<{ email: string; premium_jusqua: Date }>(
      `UPDATE etudiants SET
         premium_quota = CASE WHEN $2 = 'illimite' THEN NULL
                              WHEN ${meme} THEN COALESCE(premium_quota, 0) + $3
                              ELSE $3 END,
         premium_debut = CASE WHEN ${meme} THEN COALESCE(premium_debut, now()) ELSE now() END,
         premium_jusqua = CASE WHEN premium_jusqua > now() AND (COALESCE(premium_formule, 'illimite') = $2 OR $2 = 'illimite')
                               THEN premium_jusqua ELSE now() END + ($4 || ' days')::interval,
         premium_formule = $2
       WHERE id = $1 RETURNING email, premium_jusqua`,
      [etudiantId, formule, FORMULES.essentiel.adaptations, String(DUREE_JOURS)]
    );
    if (!e.rows[0]) {
      await client.query("ROLLBACK");
      return null;
    }
    await client.query(
      `INSERT INTO paiements (etudiant_id, montant, moyen, reference, note, statut, traite_le)
       VALUES ($1, $2, 'whatsapp', $3, NULLIF($4, ''), 'valide', now())`,
      [etudiantId, FORMULES[formule].prix, `premium:${formule}`, note]
    );
    await client.query("COMMIT");
    return { email: e.rows[0].email, jusqua: new Date(e.rows[0].premium_jusqua).toISOString() };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Retire l'accès immédiatement (erreur d'activation, remboursement…). */
export async function retirerPremium(etudiantId: string): Promise<boolean> {
  const p = await poolPremium();
  const r = await p.query("UPDATE etudiants SET premium_jusqua = now() WHERE id = $1 AND premium_jusqua > now()", [
    etudiantId,
  ]);
  return (r.rowCount ?? 0) > 0;
}

/** Enregistre un encaissement du service « On postule pour vous ». */
export async function enregistrerEncaissement(c: PoolClient, etudiantId: string, montant: number, reference: string) {
  await c.query(
    `INSERT INTO paiements (etudiant_id, montant, moyen, reference, statut, traite_le)
     VALUES ($1, $2, 'whatsapp', $3, 'valide', now())`,
    [etudiantId, montant, reference]
  );
}
