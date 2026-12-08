// Structure d'un CV, partagée entre le serveur (IA, PDF) et le navigateur
// (éditeur). Aucun import serveur ici : ce module est utilisé côté client.

export type Experience = {
  poste: string;
  entreprise: string;
  lieu: string;
  debut: string;
  fin: string;
  points: string[];
};

export type Formation = {
  diplome: string;
  etablissement: string;
  lieu: string;
  debut: string;
  fin: string;
  details: string;
};

export type Projet = { titre: string; description: string; technologies: string[] };
export type Langue = { langue: string; niveau: string };

export type CV = {
  identite: {
    nom: string;
    titre: string;
    email: string;
    telephone: string;
    ville: string;
    liens: string[];
  };
  profil: string;
  experiences: Experience[];
  formations: Formation[];
  competences: string[];
  langues: Langue[];
  projets: Projet[];
  certifications: string[];
  centres_interet: string[];
};

/** Analyse produite pour un CV adapté à une offre. */
export type Analyse = {
  score_adequation: number;
  points_forts: string[];
  competences_manquantes: string[];
  conseils: string[];
  mots_cles_offre: string[];
  /** Avertissements du contrôle anti-invention (cf. lib/cv-ia.ts). */
  alertes: string[];
};

export type StatutDocument = "en_attente" | "en_cours" | "termine" | "erreur";

export const CV_VIDE: CV = {
  identite: { nom: "", titre: "", email: "", telephone: "", ville: "", liens: [] },
  profil: "",
  experiences: [],
  formations: [],
  competences: [],
  langues: [],
  projets: [],
  certifications: [],
  centres_interet: [],
};

// --- Normalisation : tout CV (IA ou éditeur) passe par ici ----------------

const txt = (v: unknown, max: number): string =>
  (typeof v === "string" ? v : v == null ? "" : String(v)).replace(/\s+/g, " ").trim().slice(0, max);

const txtLong = (v: unknown, max: number): string =>
  (typeof v === "string" ? v : "").replace(/\r/g, "").replace(/[ \t]+/g, " ").trim().slice(0, max);

const liste = (v: unknown, maxItems: number, maxLen: number): string[] =>
  (Array.isArray(v) ? v : [])
    // Puces ou tirets parasites en tête d'élément ("- CSS" -> "CSS").
    .map((x) => txt(x, maxLen).replace(/^[-–—•·*]+\s*/, ""))
    .filter(Boolean)
    .slice(0, maxItems);

const objets = <T>(v: unknown, maxItems: number, f: (o: Record<string, unknown>) => T): T[] =>
  (Array.isArray(v) ? v : [])
    .filter((o): o is Record<string, unknown> => !!o && typeof o === "object")
    .slice(0, maxItems)
    .map(f);

/** Renvoie un CV valide et borné, quelle que soit l'entrée (JSON de l'IA,
 * données envoyées par l'éditeur…). Ne lève jamais d'exception. */
export function normaliserCV(brut: unknown): CV {
  const o = (brut && typeof brut === "object" ? brut : {}) as Record<string, unknown>;
  const id = (o.identite && typeof o.identite === "object" ? o.identite : {}) as Record<string, unknown>;
  return {
    identite: {
      nom: txt(id.nom, 120),
      titre: txt(id.titre, 160),
      email: txt(id.email, 200),
      telephone: txt(id.telephone, 40),
      ville: txt(id.ville, 120),
      liens: liste(id.liens, 6, 300),
    },
    profil: txtLong(o.profil, 1500),
    experiences: objets(o.experiences, 15, (e) => ({
      poste: txt(e.poste, 160),
      entreprise: txt(e.entreprise, 160),
      lieu: txt(e.lieu, 120),
      debut: txt(e.debut, 40),
      fin: txt(e.fin, 40),
      points: liste(e.points, 10, 400),
    })),
    formations: objets(o.formations, 10, (f) => ({
      diplome: txt(f.diplome, 200),
      etablissement: txt(f.etablissement, 200),
      lieu: txt(f.lieu, 120),
      debut: txt(f.debut, 40),
      fin: txt(f.fin, 40),
      details: txtLong(f.details, 600),
    })),
    competences: liste(o.competences, 40, 80),
    langues: objets(o.langues, 8, (l) => ({ langue: txt(l.langue, 60), niveau: txt(l.niveau, 60) })),
    projets: objets(o.projets, 10, (p) => ({
      titre: txt(p.titre, 160),
      description: txtLong(p.description, 800),
      technologies: liste(p.technologies, 15, 60),
    })),
    certifications: liste(o.certifications, 15, 200),
    centres_interet: liste(o.centres_interet, 10, 100),
  };
}

export function normaliserAnalyse(brut: unknown): Analyse {
  const o = (brut && typeof brut === "object" ? brut : {}) as Record<string, unknown>;
  const score = Number(o.score_adequation);
  return {
    score_adequation: Number.isFinite(score) ? Math.max(0, Math.min(100, Math.round(score))) : 0,
    points_forts: liste(o.points_forts, 8, 300),
    competences_manquantes: liste(o.competences_manquantes, 10, 200),
    conseils: liste(o.conseils, 8, 400),
    mots_cles_offre: liste(o.mots_cles_offre, 25, 80),
    alertes: liste(o.alertes, 10, 300),
  };
}

/** Texte brut du CV (copier-coller, recherche de mots du contrôle anti-invention). */
export function cvEnTexte(cv: CV): string {
  const l: string[] = [];
  const i = cv.identite;
  l.push([i.nom, i.titre].filter(Boolean).join(" — "));
  l.push([i.email, i.telephone, i.ville, ...i.liens].filter(Boolean).join(" · "));
  if (cv.profil) l.push("", "PROFIL", cv.profil);
  if (cv.experiences.length) {
    l.push("", "EXPÉRIENCES");
    for (const e of cv.experiences) {
      l.push(`${e.poste} — ${e.entreprise}${e.lieu ? `, ${e.lieu}` : ""} (${[e.debut, e.fin].filter(Boolean).join(" – ")})`);
      for (const p of e.points) l.push(`• ${p}`);
    }
  }
  if (cv.formations.length) {
    l.push("", "FORMATION");
    for (const f of cv.formations) {
      l.push(`${f.diplome} — ${f.etablissement} (${[f.debut, f.fin].filter(Boolean).join(" – ")})`);
      if (f.details) l.push(f.details);
    }
  }
  if (cv.projets.length) {
    l.push("", "PROJETS");
    for (const p of cv.projets) l.push(`${p.titre} : ${p.description}${p.technologies.length ? ` (${p.technologies.join(", ")})` : ""}`);
  }
  if (cv.competences.length) l.push("", "COMPÉTENCES", cv.competences.join(", "));
  if (cv.langues.length) l.push("", "LANGUES", cv.langues.map((x) => `${x.langue}${x.niveau ? ` (${x.niveau})` : ""}`).join(", "));
  if (cv.certifications.length) l.push("", "CERTIFICATIONS", cv.certifications.join(", "));
  if (cv.centres_interet.length) l.push("", "CENTRES D'INTÉRÊT", cv.centres_interet.join(", "));
  return l.join("\n").trim();
}
