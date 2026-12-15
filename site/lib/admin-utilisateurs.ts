import { poolPremium, CONSOMMEES, DEBUT_SEMAINE } from "./premium";
import { normaliserCV, SECTIONS_DEFAUT, sectionsOrdonnees, sectionLibre, type CV } from "./cv-types";
import type { Formule } from "./premium-config";
import { SCORE_SQL } from "./cv";

// Vue admin complète des comptes étudiants : TOUS les comptes (vérifiés ou
// non), avec leur activité (CV de base, adaptations, lettres, candidatures,
// paiements, relances). Lecture seule.

const CHAMPS = `
  e.id, e.email, e.nom, e.email_verifie, e.cree_le, e.derniere_connexion, e.consentement_le,
  e.pref_domaines, e.pref_ville, e.relances_ok,
  CASE WHEN e.premium_jusqua > now() THEN COALESCE(e.premium_formule, 'illimite') END AS formule,
  e.premium_jusqua,
  CASE WHEN e.premium_jusqua > now() AND e.premium_formule = 'essentiel'
       THEN GREATEST(0, COALESCE(e.premium_quota, 0) - (${CONSOMMEES("pack", "e.premium_debut")}))::int END AS pack_restantes,
  (SELECT count(*) FROM cv_documents d WHERE d.etudiant_id = e.id AND d.type = 'base')::int AS cv_base,
  (SELECT count(*) FROM cv_documents d WHERE d.etudiant_id = e.id AND d.type = 'base' AND d.statut = 'erreur')::int AS cv_base_erreurs,
  (SELECT count(*) FROM quota_adaptations q WHERE q.etudiant_id = e.id)::int AS adaptations,
  (SELECT count(*) FROM quota_adaptations q WHERE q.etudiant_id = e.id AND q.cree_le >= ${DEBUT_SEMAINE})::int AS adaptations_semaine,
  (SELECT count(*) FROM cv_documents d WHERE d.etudiant_id = e.id AND d.type = 'adapte' AND d.statut = 'erreur')::int AS erreurs,
  (SELECT count(*) FROM cv_documents d WHERE d.etudiant_id = e.id AND d.lettre IS NOT NULL)::int AS lettres,
  (SELECT max(cree_le) FROM cv_documents d WHERE d.etudiant_id = e.id AND d.type = 'adapte') AS derniere_adaptation,
  (SELECT count(*) FROM commandes_candidatures c WHERE c.etudiant_id = e.id)::int AS commandes,
  (SELECT COALESCE(sum(montant), 0) FROM paiements p WHERE p.etudiant_id = e.id AND p.statut = 'valide')::int AS paye,
  (SELECT count(*) FROM relances_envoyees r WHERE r.etudiant_id = e.id)::int AS relances`;

export type Utilisateur = {
  id: string;
  email: string;
  nom: string | null;
  email_verifie: boolean;
  cree_le: string;
  derniere_connexion: string | null;
  consentement_le: string | null;
  pref_domaines: string[] | null;
  pref_ville: string | null;
  relances_ok: boolean | null;
  formule: Formule | null;
  premium_jusqua: string | null;
  pack_restantes: number | null;
  cv_base: number;
  cv_base_erreurs: number;
  adaptations: number;
  adaptations_semaine: number;
  erreurs: number;
  lettres: number;
  derniere_adaptation: string | null;
  commandes: number;
  paye: number;
  relances: number;
};

export async function listerUtilisateurs(): Promise<Utilisateur[]> {
  const p = await poolPremium();
  const { rows } = await p.query<Utilisateur>(`SELECT ${CHAMPS} FROM etudiants e ORDER BY e.cree_le DESC LIMIT 500`);
  return rows;
}

export type StatsUtilisateurs = {
  comptes: number;
  verifies: number;
  avecCvBase: number;
  ontAdapte: number;
  adaptations: number;
  adaptations7j: number;
  lettres: number;
  actifs7j: number;
  inscrits7j: number;
};

export async function statsUtilisateurs(): Promise<StatsUtilisateurs> {
  const p = await poolPremium();
  const { rows } = await p.query<StatsUtilisateurs>(`SELECT
    (SELECT count(*) FROM etudiants)::int AS comptes,
    (SELECT count(*) FROM etudiants WHERE email_verifie)::int AS verifies,
    (SELECT count(DISTINCT etudiant_id) FROM cv_documents WHERE type = 'base')::int AS "avecCvBase",
    (SELECT count(DISTINCT etudiant_id) FROM quota_adaptations)::int AS "ontAdapte",
    (SELECT count(*) FROM quota_adaptations)::int AS adaptations,
    (SELECT count(*) FROM quota_adaptations WHERE cree_le > now() - interval '7 days')::int AS "adaptations7j",
    (SELECT count(*) FROM cv_documents WHERE lettre IS NOT NULL)::int AS lettres,
    (SELECT count(*) FROM etudiants WHERE derniere_connexion > now() - interval '7 days')::int AS "actifs7j",
    (SELECT count(*) FROM etudiants WHERE cree_le > now() - interval '7 days')::int AS "inscrits7j"`);
  return rows[0];
}

// --- Fiche d'un utilisateur -------------------------------------------------

export type DocumentAdmin = {
  id: string;
  type: "base" | "adapte";
  titre: string;
  offre_titre: string | null;
  offre_entreprise: string | null;
  statut: string;
  score: number | null;
  lettre: boolean;
  erreur: string | null;
  source: "pdf" | "texte" | null;
  cree_le: string;
  cv: CV | null;
};

export type ResumeCV = {
  sections: string[];
  experiences: number;
  projets: number;
  formations: string[];
  competences: string[];
  langues: string[];
  autres: string[];
};

/** Résumé lisible d'un CV (sections dans l'ordre de l'étudiant). */
export function resumerCV(cv: CV): ResumeCV {
  const titres = sectionsOrdonnees(cv)
    .filter((s) => {
      const libre = sectionLibre(cv, s.cle);
      if (libre) return libre.elements.length > 0;
      const v = cv[s.cle as keyof CV];
      return Array.isArray(v) ? v.length > 0 : !!v;
    })
    // Section rattachée (titre vide) : nom en clair, entre parenthèses.
    .map(
      (s) =>
        s.titre ||
        sectionLibre(cv, s.cle)?.titre ||
        `(${SECTIONS_DEFAUT.find((x) => x.cle === s.cle)?.titre ?? s.cle})`
    );
  return {
    sections: titres,
    experiences: cv.experiences.length,
    projets: cv.projets.length,
    formations: cv.formations.map((f) => [f.diplome, f.etablissement].filter(Boolean).join(" — ")),
    competences: cv.competences,
    langues: cv.langues.map((l) => (l.niveau ? `${l.langue} (${l.niveau})` : l.langue)),
    autres: cv.autres_sections.map((s) => `${s.titre} (${s.elements.length})`),
  };
}

export async function ficheUtilisateur(id: string): Promise<{
  u: Utilisateur;
  documents: DocumentAdmin[];
  paiements: { montant: number; reference: string | null; statut: string; note: string | null; cree_le: string }[];
  commandes: { quantite: number; montant: number; statut: string; cree_le: string }[];
  relances: { cle: string; commerciale: boolean; envoyee_le: string }[];
} | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const p = await poolPremium();
  const u = (await p.query<Utilisateur>(`SELECT ${CHAMPS} FROM etudiants e WHERE e.id = $1`, [id])).rows[0];
  if (!u) return null;
  const [docs, paiements, commandes, relances] = await Promise.all([
    p.query<Omit<DocumentAdmin, "cv"> & { contenu: unknown }>(
      `SELECT id, type, titre, offre_titre, offre_entreprise, statut, ${SCORE_SQL} AS score,
              lettre IS NOT NULL AS lettre, erreur,
              CASE WHEN source_pdf IS NOT NULL THEN 'pdf' WHEN source_texte IS NOT NULL THEN 'texte' END AS source,
              cree_le, contenu
         FROM cv_documents WHERE etudiant_id = $1 ORDER BY type, cree_le DESC`,
      [id]
    ),
    p.query(`SELECT montant, reference, statut, note, cree_le FROM paiements WHERE etudiant_id = $1 ORDER BY cree_le DESC`, [id]),
    p.query(`SELECT quantite, montant, statut, cree_le FROM commandes_candidatures WHERE etudiant_id = $1 ORDER BY cree_le DESC`, [id]),
    p.query(`SELECT cle, commerciale, envoyee_le FROM relances_envoyees WHERE etudiant_id = $1 ORDER BY envoyee_le DESC`, [id]),
  ]);
  return {
    u,
    documents: docs.rows.map(({ contenu, ...d }) => ({ ...d, cv: contenu ? normaliserCV(contenu) : null })),
    paiements: paiements.rows,
    commandes: commandes.rows,
    relances: relances.rows,
  };
}
