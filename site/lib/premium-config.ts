// Offres payantes, partagées entre serveur et composants client.

export const NOM_PACK = "Pack Premium";
export const PACK_PRIX_MAD = 100;
export const PACK_DUREE_JOURS = 30;
export const QUOTA_GRATUIT_MOIS = 3;

/** Service « On postule pour vous ». */
export const SERVICE_NOM = "On postule pour vous";
export const SERVICE_PRIX_MAD = 100;
export const SERVICE_CANDIDATURES = 10;

export type StatutPremium = {
  premium: boolean;
  /** Fin du Pack (ISO), si actif. */
  jusqua: string | null;
  /** Adaptations lancées ce mois-ci (hors échecs). */
  utiliseesMois: number;
  /** Adaptations gratuites restantes ce mois-ci (null si Pack actif). */
  restantes: number | null;
};
