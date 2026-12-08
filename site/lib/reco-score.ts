import type { CV } from "./cv-types";

// Recommandation d'offres à partir d'un CV : module pur (sans base de
// données), testable isolément. Pas d'IA ici : correspondance de
// compétences et de mots du titre, instantanée et gratuite.

export type OffreReco = {
  slug: string;
  poste: string;
  entite: string | null;
  ville: string | null;
  domaine: string | null;
  date_pub_iso: string | null;
  age_jours: number | null;
  texte: string;
};

export type Profil = { competences: { cle: string; libelle: string }[]; motsTitre: string[] };

export type Recommandation = Omit<OffreReco, "texte"> & { score: number; correspondances: string[] };

const MOTS_VIDES = new Set(
  "stage stagiaire stages pfe junior senior assistant assistante etudiant etudiante ingenieur eleve projet projets fin etudes chez pour avec dans des les une un et ou de du la le en au aux sur h f".split(
    " "
  )
);

/** Minuscules, sans accents ; garde + # . à l'intérieur des mots (c++, c#, node.js). */
export function norm(s: string): string {
  return ` ${(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9+#.]+/g, " ")
    .replace(/\.(?![a-z0-9])|(?<![a-z0-9])\./g, " ")
    .replace(/\s+/g, " ")
    .trim()} `;
}

export function profilDepuisCV(cv: CV): Profil {
  const competences = new Map<string, string>();
  for (const c of [...cv.competences, ...cv.projets.flatMap((p) => p.technologies)]) {
    const n = norm(c).trim();
    if (n.length >= 2 && n.length <= 40 && !competences.has(n)) competences.set(n, c.trim());
  }
  const motsTitre = new Set<string>();
  for (const t of [cv.identite.titre, ...cv.experiences.map((e) => e.poste)]) {
    for (const m of norm(t).trim().split(" ")) {
      if (m.length >= 4 && !MOTS_VIDES.has(m)) motsTitre.add(m);
    }
  }
  return { competences: [...competences].slice(0, 60).map(([cle, libelle]) => ({ cle, libelle })), motsTitre: [...motsTitre].slice(0, 30) };
}

// Textes normalisés, calculés une fois par offre (les offres restent en
// cache mémoire 10 min : sans cela, chaque frappe renormalise ~900 textes).
type Normes = { poste: string; texte: string; cible: string; ville: string };
const normes = new WeakMap<OffreReco, Normes>();
function normesDe(o: OffreReco): Normes {
  let n = normes.get(o);
  if (!n) {
    n = {
      poste: norm(o.poste),
      texte: norm(o.texte),
      cible: norm(`${o.poste} ${o.entite ?? ""} ${o.ville ?? ""}`),
      ville: norm(o.ville ?? ""),
    };
    normes.set(o, n);
  }
  return n;
}

export function scorer(o: OffreReco, p: Profil): { score: number; correspondances: string[] } {
  const { poste, texte } = normesDe(o);
  let score = 0;
  const correspondances: string[] = [];
  for (const { cle, libelle } of p.competences) {
    const motif = ` ${cle} `;
    if (poste.includes(motif)) {
      score += 4;
      correspondances.push(libelle);
    } else if (texte.includes(motif)) {
      score += 2;
      correspondances.push(libelle);
    }
  }
  let titre = 0;
  for (const m of p.motsTitre) if (poste.includes(` ${m} `)) titre += 2;
  score += Math.min(titre, 6);
  // Fraîcheur : départage les offres de pertinence égale.
  if (o.age_jours !== null) score += o.age_jours <= 7 ? 1.5 : o.age_jours <= 30 ? 0.5 : 0;
  return { score, correspondances };
}

export type Filtres = { domaines: string[]; ville: string; recherche: string };

export function recommander(offres: OffreReco[], profil: Profil | null, f: Filtres, limite = 15): Recommandation[] {
  const mots = norm(f.recherche).trim().split(" ").filter(Boolean);
  const ville = norm(f.ville).trim();
  const candidates = offres.filter((o) => {
    if (f.domaines.length && !f.domaines.includes(o.domaine ?? "Autre")) return false;
    if (ville && !normesDe(o).ville.includes(` ${ville} `)) return false;
    if (mots.length) {
      const { cible } = normesDe(o);
      if (!mots.every((m) => cible.includes(` ${m}`))) return false;
    }
    return true;
  });
  return candidates
    .map((o) => {
      const r = profil ? scorer(o, profil) : { score: 0, correspondances: [] };
      const { texte: _texte, ...reste } = o;
      return { ...reste, ...r };
    })
    .sort((a, b) => b.score - a.score || (b.date_pub_iso ?? "").localeCompare(a.date_pub_iso ?? ""))
    .slice(0, limite);
}
