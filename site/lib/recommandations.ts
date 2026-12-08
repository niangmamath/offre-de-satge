import { getPool } from "./pg";
import type { OffreReco } from "./reco-score";

// Offres actives avec un extrait de leur texte, pour la recommandation.
// Gardées 10 minutes en mémoire par instance : la liste change une fois par
// jour (scraping) et chaque frappe dans la recherche ne doit pas relire
// ~700 descriptions en base.

const DUREE_CACHE_MS = 10 * 60_000;
let cache: { t: number; offres: OffreReco[] } | null = null;
let enCours: Promise<OffreReco[]> | null = null;

async function charger(): Promise<OffreReco[]> {
  const pool = getPool();
  if (!pool) return [];
  const { rows } = await pool.query<OffreReco>(
    `SELECT slug, poste, entite, ville, domaine, date_pub_iso, age_jours,
            LEFT(COALESCE(NULLIF(texte, ''), description, ''), 4000) AS texte
     FROM offres
     WHERE masque = FALSE AND archivee = FALSE AND (age_jours IS NULL OR age_jours <= 60)`
  );
  return rows;
}

export async function offresPourRecommandation(): Promise<OffreReco[]> {
  if (cache && Date.now() - cache.t < DUREE_CACHE_MS) return cache.offres;
  // Une seule lecture même si plusieurs requêtes arrivent en même temps.
  enCours ??= charger()
    .then((offres) => {
      cache = { t: Date.now(), offres };
      return offres;
    })
    .finally(() => {
      enCours = null;
    });
  return enCours;
}
