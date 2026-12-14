// Contrôle de cohérence entre l'entreprise qui publie l'annonce (champ
// « entite », donné par la source) et l'entreprise présentée dans le texte.
// Cas réel : une annonce LinkedIn publiée par « MAROC FER » dont la
// description présente Inetum (intermédiaire qui publie pour un client, ou
// erreur de l'annonceur). Sans IA : motifs de présentation d'entreprise.

const MOTS_GENERIQUES = new Set([
  "groupe", "group", "maroc", "morocco", "maghreb", "africa", "afrique", "sa", "sarl", "sas", "ltd", "inc", "the", "les",
  "des", "and", "et", "de", "du", "la", "le", "international", "company", "societe", "services", "solutions",
]);

const norm = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Mots distinctifs d'un nom d'entreprise (« MAROC FER » -> ["fer"]). */
const motsDistinctifs = (nom: string) => norm(nom).split(" ").filter((m) => m.length >= 3 && !MOTS_GENERIQUES.has(m));

// Nom sur une seule ligne (espaces, pas de retour à la ligne).
const NOM = String.raw`([A-Z][\w&'’.-]*(?:[ \t]+(?:[A-Z][\w&'’.-]*|&|de|du|des|of)){0,4})`;
const MOTIFS = [
  new RegExp(String.raw`Description de l['’]entreprise\s*[:\-–]?\s*${NOM}`),
  new RegExp(String.raw`(?:À|A) propos (?:de|d['’])\s*${NOM}`),
  new RegExp(String.raw`About\s+${NOM}`),
  new RegExp(String.raw`(?:Rejoignez|Rejoindre|Join)\s+${NOM}`),
  new RegExp(String.raw`(?:^|[.!\n]\s*)${NOM},?\s+(?:est|is)\s+(?:un|une|le|la|l['’]|a|an|the|aujourd['’]hui|depuis|leader)\b`),
];

const PAS_UN_NOM = new Set([
  "nous", "notre", "nos", "vous", "votre", "le", "la", "les", "il", "elle", "ce", "cette", "description", "entreprise",
  "stage", "poste", "mission", "missions", "profil", "we", "our", "the", "this", "you", "your", "it", "en", "dans", "au",
  "pour", "afin", "notre entreprise", "the company", "l", "un", "une", "rejoignez", "qui", "chez", "role", "us", "being",
  "job", "about", "company", "team", "equipe", "poste", "position", "internship", "stagiaire",
]);

/** Distance d'édition (fautes de frappe : « Solenya » / « Sollenya »). */
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** Même entreprise : mot distinctif commun (ou presque), ou sigle des initiales
 * (« GLI » pour « Global Learning Institute »). */
function memeEntreprise(entite: string, autre: string): boolean {
  const a = motsDistinctifs(entite);
  const b = motsDistinctifs(autre);
  const proches = (x: string, y: string) =>
    x === y || (x.length >= 4 && y.length >= 4 && (x.startsWith(y) || y.startsWith(x))) || (x.length >= 5 && y.length >= 5 && distance(x, y) <= 2);
  if (a.some((x) => b.some((y) => proches(x, y)))) return true;
  const sigle = norm(entite).split(" ").filter(Boolean).map((m) => m[0]).join("");
  const nb = norm(autre).replace(/ /g, "");
  return sigle.length >= 2 && (nb === sigle || nb.startsWith(sigle) || norm(autre).split(" ").includes(sigle));
}

/** Entreprise présentée dans le texte de l'annonce, ou null. */
export function entrepriseDecrite(texte: string): string | null {
  for (const re of MOTIFS) {
    const m = texte.match(re);
    if (!m?.[1]) continue;
    // Coupe aux mots-outils qui suivent souvent le nom (« Inetum est… »).
    const nom = m[1]
      .replace(/\s+(?:est|is|a|has|recrute|recherche|propose)\b.*$/i, "")
      .replace(/\b(\S+)(?:\s+\1\b)+/gi, "$1") // « Inetum Inetum » -> « Inetum »
      .trim();
    const n = norm(nom);
    if (!n || PAS_UN_NOM.has(n) || n.split(" ").some((m) => PAS_UN_NOM.has(m)) || motsDistinctifs(nom).length === 0) continue;
    return nom;
  }
  return null;
}

export type Coherence = { coherente: true } | { coherente: false; entrepriseTexte: string };

/** Incohérent seulement si le texte présente clairement une AUTRE entreprise
 * et ne cite jamais celle qui publie. Dans le doute : cohérent. */
export function verifierEntreprise(entite: string | null, texte: string): Coherence {
  if (!entite || !texte) return { coherente: true };
  const mots = motsDistinctifs(entite);
  if (mots.length === 0) return { coherente: true };
  const t = ` ${norm(texte)} `;
  if (mots.some((m) => t.includes(` ${m} `))) return { coherente: true };
  const autre = entrepriseDecrite(texte);
  if (!autre) return { coherente: true };
  if (memeEntreprise(entite, autre)) return { coherente: true };
  return { coherente: false, entrepriseTexte: autre };
}
