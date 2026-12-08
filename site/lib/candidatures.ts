import type { Pool } from "pg";
import { getPool } from "./pg";
import { assurerSchema } from "./schema";
import { enregistrerEncaissement, poolPremium } from "./premium";
import { SERVICE_CANDIDATURES, SERVICE_PRIX_MAD } from "./premium-config";

// Service « On postule pour vous » : l'étudiant commande un lot de 10
// candidatures sur ses domaines, paie via WhatsApp ; l'administrateur
// démarre la commande puis enregistre chaque candidature envoyée.
// L'étudiant suit l'avancement depuis son espace.

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS commandes_candidatures (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      etudiant_id UUID NOT NULL REFERENCES etudiants(id) ON DELETE CASCADE,
      base_id UUID REFERENCES cv_documents(id) ON DELETE SET NULL,
      domaines TEXT[] NOT NULL DEFAULT '{}',
      villes TEXT NOT NULL DEFAULT '',
      telephone TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      quantite INTEGER NOT NULL,
      montant INTEGER NOT NULL,
      statut TEXT NOT NULL DEFAULT 'demandee' CHECK (statut IN ('demandee', 'en_cours', 'terminee', 'annulee')),
      autorisation_le TIMESTAMPTZ NOT NULL,
      cree_le TIMESTAMPTZ NOT NULL DEFAULT now(),
      demarree_le TIMESTAMPTZ,
      terminee_le TIMESTAMPTZ
   )`,
  "CREATE INDEX IF NOT EXISTS commandes_candidatures_etudiant_idx ON commandes_candidatures (etudiant_id, cree_le DESC)",
  "CREATE INDEX IF NOT EXISTS commandes_candidatures_statut_idx ON commandes_candidatures (statut, cree_le)",
  `CREATE TABLE IF NOT EXISTS candidatures_envoyees (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      commande_id UUID NOT NULL REFERENCES commandes_candidatures(id) ON DELETE CASCADE,
      offre_slug TEXT,
      poste TEXT NOT NULL,
      entreprise TEXT NOT NULL DEFAULT '',
      lien TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      envoyee_le TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  "CREATE INDEX IF NOT EXISTS candidatures_envoyees_commande_idx ON candidatures_envoyees (commande_id, envoyee_le DESC)",
  // Une offre du site au plus une fois par commande.
  "CREATE UNIQUE INDEX IF NOT EXISTS candidatures_envoyees_unique_idx ON candidatures_envoyees (commande_id, offre_slug) WHERE offre_slug IS NOT NULL",
];

async function pool(): Promise<Pool> {
  const p = getPool();
  if (!p) throw new Error("Base de données indisponible");
  await poolPremium(); // etudiants + paiements
  await assurerSchema(p, "candidatures", SCHEMA);
  return p;
}

export type StatutCommande = "demandee" | "en_cours" | "terminee" | "annulee";

export type Commande = {
  id: string;
  base_id: string | null;
  domaines: string[];
  villes: string;
  telephone: string;
  notes: string;
  quantite: number;
  montant: number;
  statut: StatutCommande;
  cree_le: string;
  demarree_le: string | null;
  terminee_le: string | null;
  envoyees: number;
};

export type Candidature = {
  id: string;
  offre_slug: string | null;
  poste: string;
  entreprise: string;
  lien: string;
  note: string;
  envoyee_le: string;
};

const SELECT_COMMANDE = `
  SELECT c.id, c.base_id, c.domaines, c.villes, c.telephone, c.notes, c.quantite, c.montant, c.statut,
         c.cree_le, c.demarree_le, c.terminee_le,
         (SELECT count(*)::int FROM candidatures_envoyees x WHERE x.commande_id = c.id) AS envoyees
  FROM commandes_candidatures c`;

/** Référence courte lisible, pour le message WhatsApp. */
export const referenceCommande = (id: string) => `C-${id.slice(0, 8).toUpperCase()}`;

// --- Côté étudiant -------------------------------------------------------------

export async function creerCommande(
  etudiantId: string,
  d: { baseId: string; domaines: string[]; villes: string; telephone: string; notes: string }
): Promise<{ id: string } | { refus: string }> {
  const p = await pool();
  const base = await p.query("SELECT 1 FROM cv_documents WHERE id = $1 AND etudiant_id = $2 AND type = 'base' AND statut = 'termine'", [
    d.baseId,
    etudiantId,
  ]);
  if (!base.rowCount) return { refus: "Choisissez un CV de base prêt (déposez-en un d'abord)." };
  const attente = await p.query<{ n: string }>(
    "SELECT count(*) AS n FROM commandes_candidatures WHERE etudiant_id = $1 AND statut = 'demandee'",
    [etudiantId]
  );
  if (Number(attente.rows[0].n) >= 2)
    return { refus: "Vous avez déjà une commande en attente de paiement : finalisez-la sur WhatsApp." };
  const { rows } = await p.query<{ id: string }>(
    `INSERT INTO commandes_candidatures (etudiant_id, base_id, domaines, villes, telephone, notes, quantite, montant, autorisation_le)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now()) RETURNING id`,
    [etudiantId, d.baseId, d.domaines, d.villes, d.telephone, d.notes, SERVICE_CANDIDATURES, SERVICE_PRIX_MAD]
  );
  return { id: rows[0].id };
}

export async function listerCommandesEtudiant(etudiantId: string): Promise<(Commande & { candidatures: Candidature[] })[]> {
  const p = await pool();
  const { rows } = await p.query<Commande>(`${SELECT_COMMANDE} WHERE c.etudiant_id = $1 ORDER BY c.cree_le DESC LIMIT 20`, [
    etudiantId,
  ]);
  if (!rows.length) return [];
  const cands = await p.query<Candidature & { commande_id: string }>(
    `SELECT id, commande_id, offre_slug, poste, entreprise, lien, note, envoyee_le
     FROM candidatures_envoyees WHERE commande_id = ANY($1) ORDER BY envoyee_le DESC`,
    [rows.map((r) => r.id)]
  );
  return rows.map((c) => ({ ...c, candidatures: cands.rows.filter((x) => x.commande_id === c.id) }));
}

export async function commandeDeEtudiant(etudiantId: string, id: string): Promise<Commande | null> {
  const p = await pool();
  const { rows } = await p.query<Commande>(`${SELECT_COMMANDE} WHERE c.id = $1 AND c.etudiant_id = $2`, [id, etudiantId]);
  return rows[0] ?? null;
}

// --- Côté administrateur ---------------------------------------------------------

export type CommandeAdmin = Commande & { etudiant_id: string; email: string; nom: string | null };

export async function listerCommandesAdmin(): Promise<CommandeAdmin[]> {
  const p = await pool();
  const { rows } = await p.query<CommandeAdmin>(
    `SELECT c.id, c.etudiant_id, e.email, e.nom, c.base_id, c.domaines, c.villes, c.telephone, c.notes, c.quantite,
            c.montant, c.statut, c.cree_le, c.demarree_le, c.terminee_le,
            (SELECT count(*)::int FROM candidatures_envoyees x WHERE x.commande_id = c.id) AS envoyees
     FROM commandes_candidatures c JOIN etudiants e ON e.id = c.etudiant_id
     ORDER BY CASE c.statut WHEN 'en_cours' THEN 0 WHEN 'demandee' THEN 1 ELSE 2 END, c.cree_le DESC
     LIMIT 200`
  );
  return rows;
}

export async function commandeAdmin(id: string): Promise<(CommandeAdmin & { candidatures: Candidature[] }) | null> {
  const p = await pool();
  const { rows } = await p.query<CommandeAdmin>(
    `SELECT c.id, c.etudiant_id, e.email, e.nom, c.base_id, c.domaines, c.villes, c.telephone, c.notes, c.quantite,
            c.montant, c.statut, c.cree_le, c.demarree_le, c.terminee_le,
            (SELECT count(*)::int FROM candidatures_envoyees x WHERE x.commande_id = c.id) AS envoyees
     FROM commandes_candidatures c JOIN etudiants e ON e.id = c.etudiant_id WHERE c.id = $1`,
    [id]
  );
  if (!rows[0]) return null;
  const cands = await p.query<Candidature>(
    `SELECT id, offre_slug, poste, entreprise, lien, note, envoyee_le
     FROM candidatures_envoyees WHERE commande_id = $1 ORDER BY envoyee_le DESC`,
    [id]
  );
  return { ...rows[0], candidatures: cands.rows };
}

/** Paiement reçu : la commande démarre et l'encaissement est enregistré. */
export async function demarrerCommande(id: string): Promise<{ email: string } | null> {
  const p = await pool();
  const client = await p.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<{ etudiant_id: string; montant: number; email: string }>(
      `UPDATE commandes_candidatures c SET statut = 'en_cours', demarree_le = now()
       FROM etudiants e
       WHERE c.id = $1 AND c.statut = 'demandee' AND e.id = c.etudiant_id
       RETURNING c.etudiant_id, c.montant, e.email`,
      [id]
    );
    if (!rows[0]) {
      await client.query("ROLLBACK");
      return null;
    }
    await enregistrerEncaissement(client, rows[0].etudiant_id, rows[0].montant, `candidatures ${referenceCommande(id)}`);
    await client.query("COMMIT");
    return { email: rows[0].email };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function annulerCommande(id: string): Promise<boolean> {
  const p = await pool();
  const r = await p.query("UPDATE commandes_candidatures SET statut = 'annulee' WHERE id = $1 AND statut = 'demandee'", [id]);
  return (r.rowCount ?? 0) > 0;
}

/** Enregistre une candidature envoyée. Termine la commande au 10e envoi
 * (renvoie alors l'email de l'étudiant pour le prévenir). */
export async function enregistrerCandidature(
  commandeId: string,
  c: { offreSlug: string | null; poste: string; entreprise: string; lien: string; note: string }
): Promise<{ ok: true; terminee: { email: string } | null } | { refus: string }> {
  const p = await pool();
  const client = await p.connect();
  try {
    await client.query("BEGIN");
    const cmd = await client.query<{ quantite: number; statut: string; email: string }>(
      `SELECT c.quantite, c.statut, e.email FROM commandes_candidatures c JOIN etudiants e ON e.id = c.etudiant_id
       WHERE c.id = $1 FOR UPDATE OF c`,
      [commandeId]
    );
    const r = cmd.rows[0];
    if (!r) {
      await client.query("ROLLBACK");
      return { refus: "Commande introuvable." };
    }
    if (r.statut !== "en_cours") {
      await client.query("ROLLBACK");
      return { refus: "La commande n'est pas en cours (paiement non confirmé ou déjà terminée)." };
    }
    const n = await client.query<{ n: string }>("SELECT count(*) AS n FROM candidatures_envoyees WHERE commande_id = $1", [
      commandeId,
    ]);
    if (Number(n.rows[0].n) >= r.quantite) {
      await client.query("ROLLBACK");
      return { refus: "Toutes les candidatures de cette commande ont déjà été envoyées." };
    }
    const ins = await client.query(
      `INSERT INTO candidatures_envoyees (commande_id, offre_slug, poste, entreprise, lien, note)
       VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`,
      [commandeId, c.offreSlug, c.poste, c.entreprise, c.lien, c.note]
    );
    if (!ins.rowCount) {
      await client.query("ROLLBACK");
      return { refus: "Cette offre a déjà été envoyée pour cette commande." };
    }
    let terminee: { email: string } | null = null;
    if (Number(n.rows[0].n) + 1 >= r.quantite) {
      await client.query("UPDATE commandes_candidatures SET statut = 'terminee', terminee_le = now() WHERE id = $1", [
        commandeId,
      ]);
      terminee = { email: r.email };
    }
    await client.query("COMMIT");
    return { ok: true, terminee };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function supprimerCandidature(commandeId: string, candidatureId: string): Promise<boolean> {
  const p = await pool();
  const r = await p.query(
    `DELETE FROM candidatures_envoyees x USING commandes_candidatures c
     WHERE x.id = $2 AND x.commande_id = $1 AND c.id = x.commande_id AND c.statut = 'en_cours'`,
    [commandeId, candidatureId]
  );
  return (r.rowCount ?? 0) > 0;
}
