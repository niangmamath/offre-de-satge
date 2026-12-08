import { cvEnTexte, normaliserAnalyse, normaliserCV, type Analyse, type CV } from "./cv-types";

// Reconstruction du CV adapté à partir du PLAN renvoyé par l'IA (module
// pur, sans dépendance serveur : testable isolément).
//
// Anti-invention : les faits (poste, entreprise, lieu, dates, diplôme,
// établissement) sont toujours recopiés du CV d'origine ; l'IA ne fournit
// que des références (index), des reformulations et un ordre. Les
// compétences sont filtrées sur celles du CV d'origine, et tout mot-clé
// de l'offre ou chiffre apparu dans le texte réécrit sans exister dans
// l'original produit une alerte visible par l'étudiant.

export const norm = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9+#.]+/g, " ")
    // Le point n'est gardé qu'à l'intérieur d'un mot (node.js, asp.net) :
    // « Kubernetes. » en fin de phrase doit donner « kubernetes ».
    .replace(/\.(?![a-z0-9])|(?<![a-z0-9])\./g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Compétence proposée par l'IA -> libellé exact du CV d'origine, ou null. */
export function retrouverCompetence(c: string, origine: string[]): string | null {
  const n = norm(c);
  if (!n) return null;
  for (const o of origine) {
    const no = norm(o);
    if (no === n || (n.length >= 3 && no.length >= 3 && (no.includes(n) || n.includes(no)))) return o;
  }
  return null;
}

function contient(texteNorm: string, motCle: string): boolean {
  const m = norm(motCle);
  return m.length >= 2 && ` ${texteNorm} `.includes(` ${m} `);
}

const entier = (v: unknown) => (Number.isInteger(v) ? (v as number) : -1);

/** Garde les éléments du plan dont la référence existe, une seule fois chacun. */
function parReference<T extends { ref?: unknown }>(items: unknown, taille: number): T[] {
  const vus = new Set<number>();
  return (Array.isArray(items) ? items : [])
    .filter((x): x is T => !!x && typeof x === "object")
    .filter((x) => {
      const r = entier(x.ref);
      if (r < 0 || r >= taille || vus.has(r)) return false;
      vus.add(r);
      return true;
    });
}

export function reconstruireAdaptation(base: CV, planBrut: unknown): { cv: CV; analyse: Analyse } {
  const plan = (planBrut && typeof planBrut === "object" ? planBrut : {}) as Record<string, unknown>;

  // Structure de l'étudiant respectée : chaque expérience et chaque projet
  // du CV d'origine est conservé, à sa place. L'IA ne fournit que la
  // reformulation ; un élément qu'elle aurait omis garde son texte d'origine.
  const pointsReformules = new Map<number, string[]>();
  for (const x of parReference<{ ref?: unknown; points?: unknown }>(plan.experiences, base.experiences.length)) {
    const points = Array.isArray(x.points) ? x.points.filter((p): p is string => typeof p === "string" && !!p.trim()) : [];
    if (points.length) pointsReformules.set(entier(x.ref), points);
  }
  const experiences = base.experiences.map((e, r) => ({ ...e, points: pointsReformules.get(r) ?? e.points }));

  const descriptions = new Map<number, string>();
  for (const x of parReference<{ ref?: unknown; description?: unknown }>(plan.projets, base.projets.length)) {
    if (typeof x.description === "string" && x.description.trim()) descriptions.set(entier(x.ref), x.description);
  }
  const projets = base.projets.map((p, r) => ({ ...p, description: descriptions.get(r) ?? p.description }));

  // Formations : jamais supprimées ni réordonnées.
  const formations = base.formations;

  // Compétences : uniquement celles du CV d'origine, pertinentes d'abord.
  const prioritaires: string[] = [];
  for (const c of Array.isArray(plan.competences) ? plan.competences : []) {
    if (typeof c !== "string") continue;
    const o = retrouverCompetence(c, base.competences);
    if (o && !prioritaires.includes(o)) prioritaires.push(o);
  }
  const competences = [...prioritaires, ...base.competences.filter((c) => !prioritaires.includes(c))];

  const cv = normaliserCV({
    ...base,
    identite: {
      ...base.identite,
      titre: typeof plan.titre_cible === "string" && plan.titre_cible.trim() ? plan.titre_cible : base.identite.titre,
    },
    // Pas de profil dans le CV d'origine : on n'en ajoute pas (structure respectée).
    profil: base.profil && typeof plan.profil === "string" && plan.profil.trim() ? plan.profil : base.profil,
    experiences,
    projets,
    formations,
    competences,
  });

  // Contrôle anti-invention du texte réécrit (profil, missions, projets).
  const analyse = normaliserAnalyse(plan.analyse);
  const alertes: string[] = [];
  const origineNorm = norm(cvEnTexte(base));
  const reecrit = norm(
    [cv.profil, ...cv.experiences.flatMap((e) => e.points), ...cv.projets.map((p) => p.description)].join(" ")
  );
  for (const m of analyse.mots_cles_offre) {
    if (!contient(origineNorm, m) && contient(reecrit, m)) {
      alertes.push(`« ${m} » apparaît dans le CV adapté mais pas dans votre CV d'origine : vérifiez que c'est exact.`);
    }
  }
  const chiffresOrigine = new Set(origineNorm.match(/\d+(?:[.,]\d+)?/g) ?? []);
  for (const c of new Set(reecrit.match(/\d+(?:[.,]\d+)?/g) ?? [])) {
    if (!chiffresOrigine.has(c)) {
      alertes.push(`Le chiffre « ${c} » n'apparaît pas dans votre CV d'origine : vérifiez-le ou supprimez-le.`);
    }
  }
  return { cv, analyse: { ...analyse, alertes: alertes.slice(0, 10) } };
}
