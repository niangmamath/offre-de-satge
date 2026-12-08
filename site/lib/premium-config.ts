// Offres payantes, partagées entre serveur et composants client.
//
// - Gratuit    : 3 adaptations par semaine (remise à zéro le lundi).
// - Essentiel  : 99 MAD, 30 adaptations valables 30 jours + lettres.
// - Illimité   : 200 MAD, adaptations illimitées pendant 30 jours + lettres
//                (usage personnel : 30 CV et 40 lettres par jour au maximum).
// Aucun renouvellement automatique : paiement manuel via WhatsApp.

export type Formule = "essentiel" | "illimite";

export const NOM_PACK = "Premium";
export const DUREE_JOURS = 30;
export const QUOTA_GRATUIT_SEMAINE = 3;
/** Garde-fous de l'offre Illimité (mêmes valeurs que les limites techniques). */
export const LIMITE_CV_PAR_JOUR = 30;
export const LIMITE_LETTRES_PAR_JOUR = 40;

export const FORMULES: Record<Formule, { nom: string; prix: number; adaptations: number | null }> = {
  essentiel: { nom: "Essentiel", prix: 99, adaptations: 30 },
  illimite: { nom: "Illimité", prix: 200, adaptations: null },
};

export const estFormule = (v: unknown): v is Formule => v === "essentiel" || v === "illimite";

/** Prix d'une adaptation dans l'offre Essentiel, formaté (« 3,30 »). */
export const prixParAdaptation = () =>
  (FORMULES.essentiel.prix / (FORMULES.essentiel.adaptations as number)).toFixed(2).replace(".", ",");

/** Service « On postule pour vous ». */
export const SERVICE_NOM = "On postule pour vous";
export const SERVICE_PRIX_MAD = 100;
export const SERVICE_CANDIDATURES = 10;

export type StatutPremium = {
  /** Abonnement payant actif (donne accès aux lettres de motivation). */
  premium: boolean;
  formule: Formule | null;
  /** Fin de l'abonnement (ISO), si actif. */
  jusqua: string | null;
  /** Essentiel : adaptations restantes sur l'abonnement (null sinon). */
  packRestantes: number | null;
  /** Adaptations lancées depuis lundi (hors échecs). */
  utiliseesSemaine: number;
  /** Adaptations gratuites restantes cette semaine. */
  restantesSemaine: number;
  /** Peut lancer une nouvelle adaptation maintenant. */
  peutAdapter: boolean;
};
