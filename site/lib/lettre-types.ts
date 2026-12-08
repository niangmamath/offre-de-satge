// Lettre de motivation (client et serveur).

export type Lettre = {
  objet: string;
  salutation: string;
  paragraphes: string[];
  formule: string;
  /** Points à vérifier (chiffres absents du CV et de l'offre). */
  alertes: string[];
  /** Affirmations non étayées retirées par la relecture automatique. */
  corrections: string[];
};

const txt = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function normaliserLettre(brut: unknown): Lettre {
  const b = (brut && typeof brut === "object" ? brut : {}) as Record<string, unknown>;
  const paragraphes = Array.isArray(b.paragraphes)
    ? b.paragraphes.map((p) => txt(p, 2000)).filter(Boolean).slice(0, 6)
    : [];
  const liste = (v: unknown) => (Array.isArray(v) ? v.map((a) => txt(a, 400)).filter(Boolean).slice(0, 10) : []);
  const alertes = liste(b.alertes);
  const corrections = liste(b.corrections);
  return {
    objet: txt(b.objet, 200),
    salutation: txt(b.salutation, 120) || "Madame, Monsieur,",
    paragraphes,
    formule: txt(b.formule, 600),
    alertes,
    corrections,
  };
}

export function lettreEnTexte(l: Lettre, nom: string): string {
  return [l.objet ? `Objet : ${l.objet}` : "", l.salutation, ...l.paragraphes, l.formule, nom]
    .filter(Boolean)
    .join("\n\n");
}
