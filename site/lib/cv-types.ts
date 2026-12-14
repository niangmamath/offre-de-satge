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
export type GroupeCompetences = { nom: string; items: string[] };

export type CleSection =
  | "profil"
  | "formations"
  | "experiences"
  | "projets"
  | "competences"
  | "langues"
  | "certifications"
  | "centres_interet"
  /** Section propre au CV de l'étudiant (« Vie associative », « Prix »…). */
  | `autre:${string}`;

/** Élément d'une section propre à l'étudiant : tous les champs sont
 * facultatifs, pour s'adapter à n'importe quel format (liste simple, ou
 * blocs titre / sous-titre / date / points). */
export type ElementLibre = { titre: string; sous_titre: string; date: string; points: string[] };
export type SectionLibre = { id: string; titre: string; elements: ElementLibre[] };

/** Section telle qu'elle figure dans le CV de l'étudiant (ordre + titre).
 * Titre vide : contenu affiché à la suite de la section précédente, avec
 * une étiquette (ex. « Certifications : » sous la Formation). */
export type SectionCV = { cle: CleSection; titre: string };

export const SECTIONS_DEFAUT: SectionCV[] = [
  { cle: "profil", titre: "Profil" },
  { cle: "experiences", titre: "Expériences" },
  { cle: "projets", titre: "Projets" },
  { cle: "formations", titre: "Formation" },
  { cle: "competences", titre: "Compétences" },
  { cle: "langues", titre: "Langues" },
  { cle: "certifications", titre: "Certifications" },
  { cle: "centres_interet", titre: "Centres d'intérêt" },
];

const CLES_SECTIONS = new Set<string>(SECTIONS_DEFAUT.map((s) => s.cle));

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
  /** Compétences rangées par catégorie, comme dans le CV d'origine (vide si
   * le CV n'en a pas). `competences` reste la liste complète, à plat. */
  groupes_competences: GroupeCompetences[];
  /** Sections du CV d'origine qui n'entrent dans aucune des cases
   * ci-dessus, conservées telles quelles (titre et contenu). */
  autres_sections: SectionLibre[];
  /** Ordre et titres des sections du CV d'origine (vide : modèle par défaut). */
  sections: SectionCV[];
};

/** Sections à afficher, dans l'ordre de l'étudiant ; une section non listée
 * mais remplie (ajoutée dans l'éditeur) vient ensuite avec son titre par défaut. */
export function sectionsOrdonnees(cv: CV): SectionCV[] {
  const vues = new Set<string>(cv.sections.map((s) => s.cle));
  const libres = cv.autres_sections.map((x): SectionCV => ({ cle: `autre:${x.id}`, titre: x.titre }));
  return [...cv.sections, ...[...SECTIONS_DEFAUT, ...libres].filter((s) => !vues.has(s.cle))];
}

export const sectionLibre = (cv: CV, cle: string): SectionLibre | undefined =>
  cle.startsWith("autre:") ? cv.autres_sections.find((x) => `autre:${x.id}` === cle) : undefined;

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
  groupes_competences: [],
  autres_sections: [],
  sections: [],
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

const objets = <T>(v: unknown, maxItems: number, f: (o: Record<string, unknown>, i: number) => T): T[] =>
  (Array.isArray(v) ? v : [])
    .filter((o): o is Record<string, unknown> => !!o && typeof o === "object")
    .slice(0, maxItems)
    .map((o, i) => f(o, i));

/** Renvoie un CV valide et borné, quelle que soit l'entrée (JSON de l'IA,
 * données envoyées par l'éditeur…). Ne lève jamais d'exception. */
export function normaliserCV(brut: unknown): CV {
  const o = (brut && typeof brut === "object" ? brut : {}) as Record<string, unknown>;
  const id = (o.identite && typeof o.identite === "object" ? o.identite : {}) as Record<string, unknown>;
  const groupes = objets(o.groupes_competences, 10, (g) => ({ nom: txt(g.nom, 80), items: liste(g.items, 30, 80) })).filter(
    (g) => g.items.length
  );
  const ids = new Set<string>();
  const autres = objets(o.autres_sections, 8, (x, i) => {
    // Identifiant stable (référencé par `sections`) : celui fourni, sinon a1, a2…
    let idSec = txt(x.id, 20).replace(/[^\w-]/g, "") || `a${i + 1}`;
    while (ids.has(idSec)) idSec += "x";
    ids.add(idSec);
    return {
      id: idSec,
      titre: txt(x.titre, 80),
      elements: objets(x.elements, 20, (el) => ({
        titre: txt(el.titre, 200),
        sous_titre: txt(el.sous_titre, 200),
        date: txt(el.date, 40),
        points: liste(el.points, 8, 400),
      })).filter((el) => el.titre || el.sous_titre || el.points.length),
    };
  }).filter((x) => x.elements.length);
  const clesValides = new Set<string>([...CLES_SECTIONS, ...autres.map((x) => `autre:${x.id}`)]);
  const vues = new Set<string>();
  const sections = objets(o.sections, 20, (s) => ({ cle: txt(s.cle, 30) as CleSection, titre: txt(s.titre, 80) })).filter(
    (s) => clesValides.has(s.cle) && !vues.has(s.cle) && !!vues.add(s.cle)
  );
  let competences = liste(o.competences, 40, 80);
  // Compétences par catégorie : la liste à plat doit toutes les contenir
  // (recherche de mots-clés, recommandations d'offres).
  if (groupes.length) competences = [...new Set([...competences, ...groupes.flatMap((g) => g.items)])].slice(0, 60);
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
    competences,
    langues: objets(o.langues, 8, (l) => ({ langue: txt(l.langue, 60), niveau: txt(l.niveau, 60) })),
    projets: objets(o.projets, 10, (p) => ({
      titre: txt(p.titre, 160),
      description: txtLong(p.description, 800),
      technologies: liste(p.technologies, 15, 60),
    })),
    certifications: liste(o.certifications, 15, 200),
    centres_interet: liste(o.centres_interet, 10, 100),
    groupes_competences: groupes,
    autres_sections: autres,
    sections,
  };
}

export function normaliserAnalyse(brut: unknown): Analyse {
  const o = (brut && typeof brut === "object" ? brut : {}) as Record<string, unknown>;
  let score = Number(o.score_adequation);
  // Le modèle répond parfois sur 10 (« 6 » pour 60 %) : affiché « 6 % », le
  // score décourageait l'étudiant. Une note de 1 à 10 accompagnée de points
  // forts est une note sur 10 ; un vrai score aussi bas n'en aurait pas.
  if (Number.isFinite(score) && score > 0 && score <= 10 && liste(o.points_forts, 8, 300).length > 0) score *= 10;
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
  for (const s of cv.autres_sections) {
    l.push("", s.titre.toUpperCase());
    for (const el of s.elements) {
      l.push([el.titre, el.sous_titre, el.date && `(${el.date})`].filter(Boolean).join(" — "));
      for (const p of el.points) l.push(`• ${p}`);
    }
  }
  return l.join("\n").trim();
}
