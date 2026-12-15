import type { Pool } from "pg";
import { getPool } from "./pg";
import { ensureSchemaEtudiants } from "./etudiants";
import { assurerSchema } from "./schema";
import { preparerPremium, statutPremiumAvec } from "./premium";
import { FORMULES, LIMITE_CV_PAR_JOUR, QUOTA_GRATUIT_SEMAINE, type StatutPremium } from "./premium-config";
import type { Lettre } from "./lettre-types";
import { IAErreur } from "./ia";
import { adapterCV, extraireCV } from "./cv-ia";
import { normaliserAnalyse, normaliserCV, type Analyse, type CV, type StatutDocument } from "./cv-types";

// CV des étudiants + FILE DE TRAITEMENT IA dans la même table.
//
// Chaque document est une tâche : "base" (extraction d'un CV collé ou
// PDF) ou "adapte" (adaptation d'un CV de base à une offre). Le traitement
// est asynchrone et tolérant aux pannes :
// - réservation atomique d'une tâche par une instance (FOR UPDATE SKIP
//   LOCKED) : des dizaines d'instances serverless peuvent travailler en
//   parallèle sans jamais traiter deux fois la même tâche ;
// - plafond global de tâches simultanées (IA_PARALLELE) pour rester sous
//   les limites de débit de Groq ;
// - verrou à durée limitée : une instance qui meurt en cours de route
//   libère sa tâche, reprise automatiquement ;
// - erreurs passagères (429, 5xx, délai) replanifiées avec un délai
//   exponentiel, abandon après TENTATIVES_MAX ; une limite de débit (429)
//   attend le délai demandé par Groq sans consommer d'essai, dans la
//   limite d'ATTENTE_MAX_MINUTES depuis la création du document ;
// - la file est relancée après chaque création ET à chaque consultation
//   d'un document en attente (pas besoin de cron).

const TENTATIVES_MAX = 4;
const ATTENTE_MAX_MINUTES = 30;
const VERROU_MINUTES = 4;
const PARALLELE = Number(process.env.IA_PARALLELE || 6);
export const LIMITE_EN_COURS_PAR_ETUDIANT = 3;
export const LIMITE_CREATIONS_PAR_JOUR = LIMITE_CV_PAR_JOUR;
export const MAX_DOCUMENTS = 200;

const TABLE_SQL = [
  `CREATE TABLE IF NOT EXISTS cv_documents (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      etudiant_id UUID NOT NULL REFERENCES etudiants(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('base', 'adapte')),
      base_id UUID REFERENCES cv_documents(id) ON DELETE SET NULL,
      titre TEXT NOT NULL,
      offre_slug TEXT,
      offre_titre TEXT,
      offre_entreprise TEXT,
      offre_texte TEXT,
      source_texte TEXT,
      source_pdf BYTEA,
      statut TEXT NOT NULL DEFAULT 'en_attente',
      contenu JSONB,
      contenu_ia JSONB,
      bilan JSONB, -- analyse de l'offre ("analyse" est un mot réservé PostgreSQL)
      erreur TEXT,
      tentatives INTEGER NOT NULL DEFAULT 0,
      prochain_essai TIMESTAMPTZ NOT NULL DEFAULT now(),
      verrou_jusqua TIMESTAMPTZ,
      cree_le TIMESTAMPTZ NOT NULL DEFAULT now(),
      maj_le TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  "CREATE INDEX IF NOT EXISTS cv_documents_etudiant_idx ON cv_documents (etudiant_id, cree_le DESC)",
  "CREATE INDEX IF NOT EXISTS cv_documents_file_idx ON cv_documents (statut, prochain_essai)",
  // Lettre de motivation (Pack Premium), rattachée au CV adapté.
  "ALTER TABLE cv_documents ADD COLUMN IF NOT EXISTS lettre JSONB",
];

async function ensureSchema(pool: Pool) {
  await ensureSchemaEtudiants(pool); // cv_documents référence etudiants
  await assurerSchema(pool, "cv_documents", TABLE_SQL);
}

async function pool(): Promise<Pool> {
  const p = getPool();
  if (!p) throw new Error("Base de données indisponible");
  await ensureSchema(p);
  return p;
}

export type DocumentResume = {
  id: string;
  type: "base" | "adapte";
  titre: string;
  offre_titre: string | null;
  offre_entreprise: string | null;
  statut: StatutDocument;
  score: number | null;
  cree_le: string;
  maj_le: string;
};

export type Document = DocumentResume & {
  base_id: string | null;
  offre_slug: string | null;
  contenu: CV | null;
  contenu_ia: CV | null;
  analyse: Analyse | null;
  lettre: Lettre | null;
  offre_texte: string | null;
  erreur: string | null;
  position_file: number | null;
};

// --- Création --------------------------------------------------------------

export type CreationRefus = { refus: string; premiumRequis?: boolean };

async function verifierLimites(p: Pool, etudiantId: string): Promise<CreationRefus | null> {
  const { rows } = await p.query<{ en_cours: string; jour: string; total: string }>(
    `SELECT count(*) FILTER (WHERE statut IN ('en_attente', 'en_cours')) AS en_cours,
            count(*) FILTER (WHERE cree_le > now() - interval '1 day') AS jour,
            count(*) AS total
     FROM cv_documents WHERE etudiant_id = $1`,
    [etudiantId]
  );
  const r = rows[0];
  if (Number(r.en_cours) >= LIMITE_EN_COURS_PAR_ETUDIANT)
    return { refus: `Vous avez déjà ${LIMITE_EN_COURS_PAR_ETUDIANT} CV en cours de traitement : attendez qu'ils soient terminés.` };
  if (Number(r.jour) >= LIMITE_CREATIONS_PAR_JOUR)
    return { refus: `Limite de ${LIMITE_CREATIONS_PAR_JOUR} CV par jour atteinte, réessayez demain.` };
  if (Number(r.total) >= MAX_DOCUMENTS)
    return { refus: `Vous avez atteint ${MAX_DOCUMENTS} documents : supprimez-en quelques-uns.` };
  return null;
}

export async function creerBase(
  etudiantId: string,
  source: { titre: string; texte?: string; pdf?: Buffer }
): Promise<{ id: string } | CreationRefus> {
  const p = await pool();
  const refus = await verifierLimites(p, etudiantId);
  if (refus) return refus;
  const { rows } = await p.query<{ id: string }>(
    `INSERT INTO cv_documents (etudiant_id, type, titre, source_texte, source_pdf)
     VALUES ($1, 'base', $2, $3, $4) RETURNING id`,
    [etudiantId, source.titre, source.texte ?? null, source.pdf ?? null]
  );
  return { id: rows[0].id };
}

const refusQuota = (statut: StatutPremium): CreationRefus => ({
  refus:
    statut.formule === "essentiel"
      ? `Vous avez utilisé toutes les adaptations de votre offre ${FORMULES.essentiel.nom} et vos ${QUOTA_GRATUIT_SEMAINE} adaptations gratuites de la semaine. Passez à l'offre ${FORMULES.illimite.nom} pour continuer.`
      : `Vous avez utilisé vos ${QUOTA_GRATUIT_SEMAINE} adaptations gratuites de la semaine (elles reviennent lundi). Passez à une offre Premium pour continuer dès maintenant.`,
  premiumRequis: true,
});

export async function creerAdaptation(
  etudiantId: string,
  baseId: string,
  offre: { slug: string | null; titre: string; entreprise: string; texte: string }
): Promise<{ id: string } | CreationRefus> {
  const p = await pool();
  const base = await p.query<{ statut: string; contenu: unknown }>(
    "SELECT statut, contenu FROM cv_documents WHERE id = $1 AND etudiant_id = $2 AND type = 'base'",
    [baseId, etudiantId]
  );
  if (!base.rows[0]) return { refus: "CV de base introuvable." };
  if (base.rows[0].statut !== "termine" || !base.rows[0].contenu)
    return { refus: "Ce CV de base n'est pas encore prêt : attendez la fin de son analyse." };
  // Quota d'abord, pour que l'étudiant voie la vraie raison du refus (le
  // contrôle définitif, à l'abri des clics simultanés, est refait plus bas).
  await preparerPremium();
  const avant = await statutPremiumAvec(p, etudiantId);
  if (!avant.peutAdapter) return refusQuota(avant);
  const refus = await verifierLimites(p, etudiantId);
  if (refus) return refus;
  const titre = `${offre.titre}${offre.entreprise ? ` — ${offre.entreprise}` : ""}`.slice(0, 200);

  // Vérification du quota gratuit ET insertion dans la même transaction,
  // verrouillée par étudiant : deux clics simultanés ne dépassent pas le quota.
  const client = await p.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`quota:${etudiantId}`]);
    const statut = await statutPremiumAvec(client, etudiantId);
    if (!statut.peutAdapter) {
      await client.query("ROLLBACK");
      return refusQuota(statut);
    }
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO cv_documents (etudiant_id, type, base_id, titre, offre_slug, offre_titre, offre_entreprise, offre_texte)
       VALUES ($1, 'adapte', $2, $3, $4, $5, $6, $7) RETURNING id`,
      [etudiantId, baseId, titre, offre.slug, offre.titre, offre.entreprise || null, offre.texte]
    );
    // Consommation enregistrée à part : supprimer le CV ne rend pas le crédit.
    await client.query("INSERT INTO quota_adaptations (document_id, etudiant_id, source) VALUES ($1, $2, $3)", [
      rows[0].id,
      etudiantId,
      statut.source,
    ]);
    await client.query("COMMIT");
    return { id: rows[0].id };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// --- Lecture / modification (toujours restreintes au propriétaire) --------

/** Score d'adéquation en %, corrigé pour les analyses où le modèle avait
 * répondu sur 10 (« 6 » pour 60 %, cf. normaliserAnalyse) : appliqué à la
 * lecture, les analyses déjà enregistrées sont donc corrigées aussi. */
export const SCORE_SQL = `(CASE WHEN (bilan->>'score_adequation')::int BETWEEN 1 AND 10
    AND jsonb_array_length(COALESCE(bilan->'points_forts', '[]'::jsonb)) > 0
  THEN (bilan->>'score_adequation')::int * 10 ELSE (bilan->>'score_adequation')::int END)`;

export async function listerDocuments(etudiantId: string): Promise<DocumentResume[]> {
  const p = await pool();
  const { rows } = await p.query<DocumentResume>(
    `SELECT id, type, titre, offre_titre, offre_entreprise, statut,
            ${SCORE_SQL} AS score, cree_le, maj_le
     FROM cv_documents WHERE etudiant_id = $1 ORDER BY cree_le DESC`,
    [etudiantId]
  );
  return rows;
}

export async function lireDocument(etudiantId: string, id: string): Promise<Document | null> {
  const p = await pool();
  const { rows } = await p.query<Document>(
    `SELECT id, type, titre, base_id, offre_slug, offre_titre, offre_entreprise, statut,
            contenu, contenu_ia, bilan AS analyse, lettre, offre_texte, erreur, cree_le, maj_le,
            ${SCORE_SQL} AS score,
            CASE WHEN statut = 'en_attente' THEN (
              SELECT count(*)::int FROM cv_documents a
              WHERE a.statut IN ('en_attente', 'en_cours') AND a.cree_le < d.cree_le
            ) END AS position_file
     FROM cv_documents d WHERE id = $1 AND etudiant_id = $2`,
    [id, etudiantId]
  );
  const doc = rows[0];
  if (!doc) return null;
  return doc.analyse ? { ...doc, analyse: normaliserAnalyse(doc.analyse) } : doc;
}

/** Contenu d'un CV pour l'administrateur (service « On postule pour vous »). */
export async function lireContenuAdmin(id: string): Promise<{ contenu: unknown; titre: string } | null> {
  const p = await pool();
  const { rows } = await p.query<{ contenu: unknown; titre: string }>(
    "SELECT contenu, titre FROM cv_documents WHERE id = $1 AND statut = 'termine' AND contenu IS NOT NULL",
    [id]
  );
  return rows[0] ?? null;
}

/** Enregistre la lettre de motivation d'un CV adapté terminé. */
export async function enregistrerLettre(etudiantId: string, id: string, lettre: Lettre): Promise<boolean> {
  const p = await pool();
  const res = await p.query(
    `UPDATE cv_documents SET lettre = $3, maj_le = now()
     WHERE id = $1 AND etudiant_id = $2 AND type = 'adapte' AND statut = 'termine'`,
    [id, etudiantId, JSON.stringify(lettre)]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function enregistrerContenu(
  etudiantId: string,
  id: string,
  contenu: unknown,
  titre?: string
): Promise<boolean> {
  const p = await pool();
  const res = await p.query(
    `UPDATE cv_documents SET contenu = $3, titre = COALESCE(NULLIF($4, ''), titre), maj_le = now()
     WHERE id = $1 AND etudiant_id = $2 AND statut = 'termine'`,
    [id, etudiantId, JSON.stringify(normaliserCV(contenu)), (titre ?? "").trim().slice(0, 200)]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function supprimerDocument(etudiantId: string, id: string): Promise<boolean> {
  const p = await pool();
  await preparerPremium();
  // Une adaptation en erreur n'a rien coûté : sa suppression ne doit pas
  // la faire compter. Les autres restent comptées (quota non remboursé).
  const res = await p.query(
    `WITH supprime AS (DELETE FROM cv_documents WHERE id = $1 AND etudiant_id = $2 RETURNING id, statut)
     , rendu AS (DELETE FROM quota_adaptations q USING supprime s WHERE q.document_id = s.id AND s.statut = 'erreur')
     SELECT count(*)::int AS n FROM supprime`,
    [id, etudiantId]
  );
  return Number(res.rows[0]?.n ?? 0) > 0;
}

/** Relance une tâche en erreur (l'étudiant clique sur « Réessayer »). */
export async function relancerDocument(etudiantId: string, id: string): Promise<boolean> {
  const p = await pool();
  const res = await p.query(
    `UPDATE cv_documents SET statut = 'en_attente', tentatives = 0, erreur = NULL,
            prochain_essai = now(), maj_le = now()
     WHERE id = $1 AND etudiant_id = $2 AND statut = 'erreur'`,
    [id, etudiantId]
  );
  return (res.rowCount ?? 0) > 0;
}

// --- File de traitement ----------------------------------------------------

type Tache = {
  id: string;
  type: "base" | "adapte";
  base_id: string | null;
  offre_titre: string | null;
  offre_entreprise: string | null;
  offre_texte: string | null;
  source_texte: string | null;
  source_pdf: Buffer | null;
  tentatives: number;
  cree_le: Date;
};

async function reserverTache(p: Pool): Promise<Tache | null> {
  const { rows } = await p.query<Tache>(
    `WITH actifs AS (
       SELECT count(*) AS n FROM cv_documents WHERE statut = 'en_cours' AND verrou_jusqua > now()
     ), cible AS (
       SELECT id FROM cv_documents
       WHERE ((statut = 'en_attente' AND prochain_essai <= now())
              OR (statut = 'en_cours' AND verrou_jusqua <= now()))
         AND (SELECT n FROM actifs) < $1
       ORDER BY prochain_essai, cree_le
       FOR UPDATE SKIP LOCKED
       LIMIT 1
     )
     UPDATE cv_documents d
     SET statut = 'en_cours', tentatives = d.tentatives + 1,
         verrou_jusqua = now() + ($2 || ' minutes')::interval, maj_le = now()
     FROM cible WHERE d.id = cible.id
     RETURNING d.id, d.type, d.base_id, d.offre_titre, d.offre_entreprise, d.offre_texte,
               d.source_texte, d.source_pdf, d.tentatives, d.cree_le`,
    [PARALLELE, String(VERROU_MINUTES)]
  );
  return rows[0] ?? null;
}

async function executer(p: Pool, t: Tache): Promise<void> {
  if (t.type === "base") {
    const cv = await extraireCV(
      t.source_pdf ? { pdf: t.source_pdf } : { texte: t.source_texte ?? "" }
    );
    // Rien d'exploitable (cas réel : une offre de stage collée à la place du
    // CV) : un CV vide ne permettrait aucune adaptation, on le dit tout de suite.
    if (!cv.experiences.length && !cv.formations.length && !cv.competences.length && !cv.projets.length) {
      throw new IAErreur(
        "CV vide après extraction",
        false,
        null,
        "Ce texte ne ressemble pas à un CV : aucune expérience, formation ni compétence n'a été trouvée. Vérifiez que vous avez bien collé le texte de VOTRE CV (et non une offre de stage), ou importez votre CV en PDF."
      );
    }
    // Nom absent (souvent un grand titre décoratif que l'OCR ne lit pas) :
    // celui du compte.
    if (!cv.identite.nom.trim()) {
      const r = await p.query<{ nom: string | null }>(
        "SELECT e.nom FROM etudiants e JOIN cv_documents d ON d.etudiant_id = e.id WHERE d.id = $1",
        [t.id]
      );
      cv.identite.nom = r.rows[0]?.nom?.trim() ?? "";
    }
    // Le PDF d'origine n'est plus utile une fois extrait : on ne le garde pas.
    await p.query(
      `UPDATE cv_documents SET statut = 'termine', contenu = $2, contenu_ia = $2, source_pdf = NULL,
              erreur = NULL, verrou_jusqua = NULL, maj_le = now() WHERE id = $1`,
      [t.id, JSON.stringify(cv)]
    );
    return;
  }
  const base = await p.query<{ contenu: unknown }>("SELECT contenu FROM cv_documents WHERE id = $1", [t.base_id]);
  if (!base.rows[0]?.contenu) throw new IAErreur("Le CV de base a été supprimé.", false, null, "Le CV de base a été supprimé.");
  const { cv, analyse } = await adapterCV(normaliserCV(base.rows[0].contenu), {
    titre: t.offre_titre ?? "",
    entreprise: t.offre_entreprise ?? "",
    texte: t.offre_texte ?? "",
  });
  await p.query(
    `UPDATE cv_documents SET statut = 'termine', contenu = $2, contenu_ia = $2, bilan = $3,
            erreur = NULL, verrou_jusqua = NULL, maj_le = now() WHERE id = $1`,
    [t.id, JSON.stringify(cv), JSON.stringify(normaliserAnalyse(analyse))]
  );
}

async function echec(p: Pool, t: Tache, e: unknown): Promise<void> {
  const err = e instanceof IAErreur ? e : null;
  const reessayable = err ? err.reessayable : true;
  const message = e instanceof Error ? e.message : String(e);
  console.error(`[cv] tâche ${t.id} (essai ${t.tentatives}) :`, message);
  const ageMin = (Date.now() - new Date(t.cree_le).getTime()) / 60_000;
  if (err?.attenteS != null && ageMin < ATTENTE_MAX_MINUTES) {
    // Limite de débit : on attend le délai demandé, l'essai n'est pas décompté.
    const delaiS = err.attenteS + Math.floor(Math.random() * 10);
    await p.query(
      `UPDATE cv_documents SET statut = 'en_attente', verrou_jusqua = NULL,
              tentatives = GREATEST(tentatives - 1, 0),
              prochain_essai = now() + ($2 || ' seconds')::interval, maj_le = now() WHERE id = $1`,
      [t.id, String(delaiS)]
    );
    return;
  }
  if (reessayable && t.tentatives < TENTATIVES_MAX) {
    // 15 s, 30 s, 60 s… + aléa, pour étaler les reprises après une limite de débit.
    const delaiS = 15 * 2 ** (t.tentatives - 1) + Math.floor(Math.random() * 10);
    await p.query(
      `UPDATE cv_documents SET statut = 'en_attente', verrou_jusqua = NULL,
              prochain_essai = now() + ($2 || ' seconds')::interval, maj_le = now() WHERE id = $1`,
      [t.id, String(delaiS)]
    );
  } else {
    const visible = err?.messageVisible
      ? err.messageVisible
      : reessayable
      ? "Le service d'IA est momentanément saturé. Cliquez sur « Réessayer » dans quelques minutes."
      : "Le traitement a échoué. Vérifiez votre CV (PDF lisible, texte non vide) puis réessayez.";
    await p.query(
      `UPDATE cv_documents SET statut = 'erreur', erreur = $2, verrou_jusqua = NULL, maj_le = now() WHERE id = $1`,
      [t.id, visible]
    );
  }
}

/** Traite des tâches jusqu'à ce que la file soit vide, le plafond de
 * parallélisme atteint, ou le budget de temps écoulé. Appelée via after()
 * après une création ou une consultation : plusieurs appels simultanés se
 * partagent la file sans conflit. */
export async function traiterFile(budgetMs = 240_000): Promise<void> {
  const p = getPool();
  if (!p) return;
  await ensureSchema(p);
  const fin = Date.now() + budgetMs;
  while (Date.now() < fin - 115_000) {
    const t = await reserverTache(p);
    if (!t) return;
    try {
      await executer(p, t);
    } catch (e) {
      await echec(p, t, e);
    }
  }
}
