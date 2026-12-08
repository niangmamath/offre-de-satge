import type { Pool, PoolClient } from "pg";
import { getPool } from "./pg";
import { assurerSchema } from "./schema";
import { ensureSchemaEtudiants } from "./etudiants";
import { PACK_DUREE_JOURS, PACK_PRIX_MAD, QUOTA_GRATUIT_MOIS, type StatutPremium } from "./premium-config";

// Pack Premium : 3 adaptations gratuites par mois, puis Pack de 30 jours
// (adaptations illimitées + lettres de motivation), sans renouvellement
// automatique. L'étudiant écrit sur WhatsApp et paie ; l'administrateur
// active l'accès depuis l'admin. La table `paiements` garde l'historique
// des activations (et le chiffre d'affaires).

const SCHEMA = [
  "ALTER TABLE etudiants ADD COLUMN IF NOT EXISTS premium_jusqua TIMESTAMPTZ",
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

/** Statut à partir d'une connexion (utilisable dans une transaction). */
export async function statutPremiumAvec(c: Pool | PoolClient, etudiantId: string): Promise<StatutPremium> {
  const { rows } = await c.query<{ jusqua: Date | null; utilisees: string }>(
    `SELECT CASE WHEN e.premium_jusqua > now() THEN e.premium_jusqua END AS jusqua,
            (SELECT count(*) FROM cv_documents d
              WHERE d.etudiant_id = e.id AND d.type = 'adapte' AND d.statut <> 'erreur'
                AND d.cree_le >= ${DEBUT_MOIS}) AS utilisees
     FROM etudiants e WHERE e.id = $1`,
    [etudiantId]
  );
  const jusqua = rows[0]?.jusqua ?? null;
  const utiliseesMois = Number(rows[0]?.utilisees ?? 0);
  return {
    premium: jusqua !== null,
    jusqua: jusqua ? new Date(jusqua).toISOString() : null,
    utiliseesMois,
    restantes: jusqua ? null : Math.max(0, QUOTA_GRATUIT_MOIS - utiliseesMois),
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
  adaptations_mois: number;
  adaptations_total: number;
};

const SELECT_ETUDIANT_ADMIN = `
  SELECT e.id, e.email, e.nom, e.cree_le, e.premium_jusqua,
         (SELECT count(*)::int FROM cv_documents d WHERE d.etudiant_id = e.id AND d.type = 'adapte'
            AND d.statut <> 'erreur' AND d.cree_le >= ${DEBUT_MOIS}) AS adaptations_mois,
         (SELECT count(*)::int FROM cv_documents d WHERE d.etudiant_id = e.id AND d.type = 'adapte'
            AND d.statut <> 'erreur') AS adaptations_total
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

export type StatsPremium = { actifs: number; inscrits: number; encaisseMois: number; encaisseTotal: number };

export async function statsPremium(): Promise<StatsPremium> {
  const p = await poolPremium();
  const { rows } = await p.query<{ actifs: string; inscrits: string; mois: string; total: string }>(
    `SELECT (SELECT count(*) FROM etudiants WHERE premium_jusqua > now()) AS actifs,
            (SELECT count(*) FROM etudiants WHERE email_verifie) AS inscrits,
            (SELECT COALESCE(sum(montant), 0) FROM paiements
              WHERE statut = 'valide' AND traite_le >= ${DEBUT_MOIS}) AS mois,
            (SELECT COALESCE(sum(montant), 0) FROM paiements WHERE statut = 'valide') AS total`
  );
  const r = rows[0];
  return { actifs: Number(r.actifs), inscrits: Number(r.inscrits), encaisseMois: Number(r.mois), encaisseTotal: Number(r.total) };
}

/** Active (ou prolonge) le Pack de 30 jours, à partir de sa fin actuelle s'il
 * est encore actif, et l'enregistre dans l'historique des paiements. */
export async function accorderPremium(
  etudiantId: string,
  note: string
): Promise<{ email: string; jusqua: string } | null> {
  const p = await poolPremium();
  const client = await p.connect();
  try {
    await client.query("BEGIN");
    const e = await client.query<{ email: string; premium_jusqua: Date }>(
      `UPDATE etudiants
       SET premium_jusqua = GREATEST(COALESCE(premium_jusqua, now()), now()) + ($2 || ' days')::interval
       WHERE id = $1 RETURNING email, premium_jusqua`,
      [etudiantId, String(PACK_DUREE_JOURS)]
    );
    if (!e.rows[0]) {
      await client.query("ROLLBACK");
      return null;
    }
    await client.query(
      `INSERT INTO paiements (etudiant_id, montant, moyen, reference, note, statut, traite_le)
       VALUES ($1, $2, 'whatsapp', 'premium', NULLIF($3, ''), 'valide', now())`,
      [etudiantId, PACK_PRIX_MAD, note]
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
