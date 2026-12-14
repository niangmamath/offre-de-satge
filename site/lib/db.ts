import { createHash, randomUUID } from "crypto";
import { getPool } from "./pg";

export type Offre = {
  url: string;
  slug: string;
  poste: string;
  entite: string | null;
  ville: string | null;
  description: string | null;
  domaine: string | null;
  type_stage: string | null;
  duree: string | null;
  source: string | null;
  date_pub_iso: string | null;
  age_jours: number | null;
  fenetre: string;
  candidats: number | null;
  indemnite: string | null;
  premiere_detection: string;
  derniere_verification: string;
  /** Description complète (page de détail uniquement, cf. getOffreBySlug). */
  texte?: string | null;
  /** Retirée du lot actif par le pipeline (cf. db_sync.py) : la page reste
   * consultable (bandeau « expirée » + noindex), l'offre n'est listée nulle part. */
  archivee?: boolean;
};

/** Au-delà, une offre est très probablement pourvue/expirée : plus de
 * balisage JobPosting, noindex et retrait du sitemap (Search Console 11/2026 :
 * les pages périmées diluaient l'indexation des offres actives). */
export const OFFRE_RECENTE_JOURS = 30;

export function estRecente(o: Pick<Offre, "age_jours">): boolean {
  return o.age_jours !== null && o.age_jours <= OFFRE_RECENTE_JOURS;
}

/** Une offre reste proposée à Google (indexation, JobPosting, sitemap) tant
 * qu'elle est encore en ligne à sa source : non archivée par le pipeline et
 * revue lors d'un relevé récent. Les stages PFE restent souvent ouverts
 * plusieurs mois : la coupure fixe à 30 jours retirait de Google des offres
 * toujours actives (409 en décembre 2026), dont celles qui apportaient des
 * clics. Plafond de 120 jours pour les annonces qui ne sont jamais retirées. */
export const OFFRE_INDEXABLE_JOURS = 120;
const VERIFICATION_MAX_JOURS = 14; // relevé en panne plus longtemps : prudence

export function estIndexable(o: Pick<Offre, "age_jours" | "derniere_verification" | "archivee">): boolean {
  if (o.archivee || o.age_jours === null || o.age_jours > OFFRE_INDEXABLE_JOURS) return false;
  const vue = new Date(o.derniere_verification).getTime();
  return Number.isFinite(vue) && Date.now() - vue <= VERIFICATION_MAX_JOURS * 86_400_000;
}

export type OffreAdmin = Offre & { masque: boolean; manuel: boolean };

/** null = DATABASE_URL absente (site pas encore relié à une base) — distinct
 * d'une liste vide (base connectée mais aucune offre convenable pour l'instant). */
export async function getOffres(): Promise<Offre[] | null> {
  const pool = getPool();
  if (!pool) return null;
  const { rows } = await pool.query<Offre>(
    `SELECT url, slug, poste, entite, ville, description, domaine, type_stage,
            duree, source, date_pub_iso, age_jours, fenetre, candidats,
            indemnite, premiere_detection, derniere_verification
     FROM offres
     WHERE masque = FALSE AND archivee = FALSE
     ORDER BY date_pub_iso DESC NULLS LAST, premiere_detection DESC`
  );
  return rows;
}

/** Variante "carte" : ne renvoie QUE les champs utilises par OffreCard
 * et OffresExplorer, pour alleger le bundle du home. OffresExplorer est
 * un composant client, donc chaque champ de chaque offre est serialise
 * dans le HTML pour l'hydratation (600 offres * ~460 octets = ~280 Ko
 * rien qu'en donnees JSON). On vire : url (le lien va vers /offre/slug),
 * candidats, premiere_detection, derniere_verification -- aucun n'est
 * utilise cote client. Description tronquee a 160 chars (line-clamp-2
 * ne montre jamais plus). Gain mesure : ~180 octets/ligne -> ~110 Ko. */
export async function getOffresCartes(): Promise<Offre[] | null> {
  const pool = getPool();
  if (!pool) return null;
  const { rows } = await pool.query<Offre>(
    `SELECT '' AS url, slug, poste, entite, ville,
            LEFT(description, 160) AS description,
            domaine, type_stage, duree, source, date_pub_iso, age_jours,
            fenetre, NULL::int AS candidats, indemnite,
            '' AS premiere_detection, '' AS derniere_verification
     FROM offres
     WHERE masque = FALSE AND archivee = FALSE
     ORDER BY date_pub_iso DESC NULLS LAST, premiere_detection DESC`
  );
  return rows;
}

/** Une offre par son slug (page de détail), ou null si absente/base non
 * configurée — la page appelante distingue les deux via getPool(). */
export async function getOffreBySlug(slug: string): Promise<Offre | null> {
  const pool = getPool();
  if (!pool) return null;
  const { rows } = await pool.query<Offre>(
    `SELECT url, slug, poste, entite, ville, description, domaine, type_stage,
            duree, source, date_pub_iso, age_jours, fenetre, candidats,
            indemnite, premiere_detection, derniere_verification, texte, archivee
     FROM offres WHERE slug = $1 AND masque = FALSE LIMIT 1`,
    [slug]
  );
  return rows[0] ?? null;
}

/** Chiffres propres au site autour d'une offre (encadré « En bref »). */
export async function getContexteOffre(
  offre: Pick<Offre, "slug" | "entite" | "domaine" | "ville">
): Promise<{ entreprise: number; domaineVille: number }> {
  const pool = getPool();
  if (!pool) return { entreprise: 0, domaineVille: 0 };
  const { rows } = await pool.query<{ entreprise: number; domaine_ville: number }>(
    `SELECT
       (SELECT count(*) FROM offres WHERE masque = FALSE AND archivee = FALSE AND entite = $1)::int AS entreprise,
       (SELECT count(*) FROM offres WHERE masque = FALSE AND archivee = FALSE AND domaine = $2 AND ville = $3 AND slug <> $4)::int AS domaine_ville`,
    [offre.entite, offre.domaine, offre.ville, offre.slug]
  );
  return { entreprise: rows[0]?.entreprise ?? 0, domaineVille: rows[0]?.domaine_ville ?? 0 };
}

export type OffreSimilaire =Pick<Offre, "slug" | "poste" | "entite" | "ville" | "date_pub_iso">;

/** Offres récentes du même domaine ou de la même ville (même domaine ET même
 * ville d'abord) : contenu propre au site + maillage interne entre pages
 * d'offres, pour qu'elles ne soient plus des pages isolées et maigres. */
export async function getOffresSimilaires(offre: Offre, limite = 6): Promise<OffreSimilaire[]> {
  const pool = getPool();
  if (!pool || (!offre.domaine && !offre.ville)) return [];
  const { rows } = await pool.query<OffreSimilaire>(
    `SELECT slug, poste, entite, ville, date_pub_iso FROM offres
     WHERE masque = FALSE AND archivee = FALSE AND slug <> $1 AND age_jours <= $4
       AND (domaine = $2 OR ville = $3)
     ORDER BY (domaine = $2 AND ville = $3) DESC, date_pub_iso DESC NULLS LAST
     LIMIT $5`,
    [offre.slug, offre.domaine, offre.ville, OFFRE_RECENTE_JOURS, limite]
  );
  return rows;
}

export async function getDerniereMaj(): Promise<string | null> {
  const pool = getPool();
  if (!pool) return null;
  const { rows } = await pool.query<{ max: string | null }>(
    "SELECT MAX(derniere_verification) AS max FROM offres"
  );
  return rows[0]?.max ?? null;
}

// --- Administration (CMS) -------------------------------------------------
// Contrat avec db_sync.py (pipeline Python) : "masque" et "manuel" ne sont
// JAMAIS écrites par ce dernier (colonnes additives absentes de son
// UPSERT_SQL) -- une offre masquée par un admin le reste même après un
// re-scraping, et une offre manuelle ne sera jamais supprimée par la purge
// du pipeline (cf. commentaire dans db_sync.py:sync()).

/** Même algorithme que db_sync._slug() (Python) : stable par construction
 * (ne dépend que de l'URL), donc un lien déjà partagé reste valide. */
function slugify(url: string, poste: string): string {
  const base = poste
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 60);
  const suffixe = createHash("sha1").update(url).digest("hex").slice(0, 8);
  return base ? `${base}-${suffixe}` : suffixe;
}

export async function getAllOffresAdmin(): Promise<OffreAdmin[]> {
  const pool = getPool();
  if (!pool) return [];
  const { rows } = await pool.query<OffreAdmin>(
    `SELECT url, slug, poste, entite, ville, description, domaine, type_stage,
            duree, source, date_pub_iso, age_jours, fenetre, candidats,
            indemnite, premiere_detection, derniere_verification, masque, manuel
     FROM offres
     WHERE archivee = FALSE
     ORDER BY premiere_detection DESC`
  );
  return rows;
}

/** Offres actives dont le texte présente une autre entreprise que celle qui
 * publie (cf. lib/coherence.ts), pour vérification dans l'admin. */
export async function getOffresIncoherentes(): Promise<
  { url: string; slug: string; poste: string; entite: string; source: string | null; entrepriseTexte: string; masque: boolean }[]
> {
  const pool = getPool();
  if (!pool) return [];
  const { verifierEntreprise } = await import("./coherence");
  const { rows } = await pool.query<{ url: string; slug: string; poste: string; entite: string; source: string | null; masque: boolean; t: string }>(
    `SELECT url, slug, poste, entite, source, masque, COALESCE(texte, description, '') AS t
     FROM offres WHERE archivee = FALSE AND entite IS NOT NULL`
  );
  return rows.flatMap(({ t, ...o }) => {
    const c = verifierEntreprise(o.entite, t);
    return c.coherente ? [] : [{ ...o, entrepriseTexte: c.entrepriseTexte }];
  });
}

export async function getOffreByUrlAdmin(url: string): Promise<OffreAdmin | null> {
  const pool = getPool();
  if (!pool) return null;
  const { rows } = await pool.query<OffreAdmin>(
    `SELECT url, slug, poste, entite, ville, description, domaine, type_stage,
            duree, source, date_pub_iso, age_jours, fenetre, candidats,
            indemnite, premiere_detection, derniere_verification, masque, manuel
     FROM offres WHERE url = $1`,
    [url]
  );
  return rows[0] ?? null;
}

export type OffreEditable = {
  poste: string;
  entite: string;
  ville: string;
  description: string;
  domaine: string;
  type_stage: string;
  duree: string;
  indemnite: string;
};

export async function updateOffre(url: string, champs: OffreEditable): Promise<boolean> {
  const pool = getPool();
  if (!pool) return false;
  const res = await pool.query(
    `UPDATE offres SET poste=$2, entite=$3, ville=$4, description=$5,
       domaine=$6, type_stage=$7, duree=$8, indemnite=$9
     WHERE url = $1`,
    [
      url,
      champs.poste,
      champs.entite,
      champs.ville,
      champs.description,
      champs.domaine,
      champs.type_stage,
      champs.duree,
      champs.indemnite,
    ]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function setMasque(url: string, masque: boolean): Promise<boolean> {
  const pool = getPool();
  if (!pool) return false;
  const res = await pool.query("UPDATE offres SET masque = $2 WHERE url = $1", [url, masque]);
  return (res.rowCount ?? 0) > 0;
}

export async function deleteOffre(url: string): Promise<boolean> {
  const pool = getPool();
  if (!pool) return false;
  const res = await pool.query("DELETE FROM offres WHERE url = $1", [url]);
  return (res.rowCount ?? 0) > 0;
}

export type NouvelleOffre = {
  poste: string;
  entite: string;
  ville: string;
  description: string;
  domaine: string;
  type_stage: string;
  duree: string;
  indemnite: string;
};

/** Retourne le slug généré, pour rediriger l'admin vers la fiche créée.
 * source="Manuel" (pas une des sources scrapées) pour distinguer l'origine
 * dans l'affichage, en plus du flag manuel=TRUE (qui, lui, pilote la
 * protection contre la purge du pipeline). */
export async function createManualOffre(o: NouvelleOffre): Promise<string> {
  const pool = getPool();
  if (!pool) throw new Error("Base de données non configurée");
  const url = `manuel:${randomUUID()}`;
  const slug = slugify(url, o.poste);
  const maintenant = new Date();
  await pool.query(
    `INSERT INTO offres (
       url, poste, entite, ville, description, domaine, type_stage, duree,
       source, date_pub_iso, age_jours, fenetre, candidats, slug, indemnite,
       premiere_detection, derniere_verification, manuel
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'Manuel',NULL,0,'NOUVEAU',NULL,$9,$10,$11,$11,TRUE)`,
    [
      url,
      o.poste,
      o.entite,
      o.ville,
      o.description,
      o.domaine,
      o.type_stage,
      o.duree,
      slug,
      o.indemnite,
      maintenant,
    ]
  );
  return slug;
}

export type OffresStats = {
  total: number;
  parFenetre: { fenetre: string; n: number }[];
  parDomaine: { domaine: string; n: number }[];
  parSource: { source: string; n: number }[];
  masquees: number;
  manuelles: number;
  archivees: number;
};

export async function getOffresStats(): Promise<OffresStats | null> {
  const pool = getPool();
  if (!pool) return null;
  const [total, parFenetre, parDomaine, parSource, masquees, manuelles, archivees] = await Promise.all([
    pool.query<{ count: string }>("SELECT count(*) FROM offres WHERE masque = FALSE AND archivee = FALSE"),
    pool.query<{ fenetre: string; n: string }>(
      "SELECT fenetre, count(*) AS n FROM offres WHERE masque = FALSE AND archivee = FALSE GROUP BY fenetre ORDER BY n DESC"
    ),
    pool.query<{ domaine: string; n: string }>(
      "SELECT COALESCE(domaine, 'Autre') AS domaine, count(*) AS n FROM offres WHERE masque = FALSE AND archivee = FALSE GROUP BY domaine ORDER BY n DESC"
    ),
    pool.query<{ source: string; n: string }>(
      "SELECT COALESCE(source, 'Inconnue') AS source, count(*) AS n FROM offres WHERE masque = FALSE AND archivee = FALSE GROUP BY source ORDER BY n DESC"
    ),
    pool.query<{ count: string }>("SELECT count(*) FROM offres WHERE masque = TRUE"),
    pool.query<{ count: string }>("SELECT count(*) FROM offres WHERE manuel = TRUE"),
    pool.query<{ count: string }>("SELECT count(*) FROM offres WHERE archivee = TRUE"),
  ]);
  return {
    total: Number(total.rows[0]?.count ?? 0),
    parFenetre: parFenetre.rows.map((r) => ({ fenetre: r.fenetre, n: Number(r.n) })),
    parDomaine: parDomaine.rows.map((r) => ({ domaine: r.domaine, n: Number(r.n) })),
    parSource: parSource.rows.map((r) => ({ source: r.source, n: Number(r.n) })),
    masquees: Number(masquees.rows[0]?.count ?? 0),
    manuelles: Number(manuelles.rows[0]?.count ?? 0),
    archivees: Number(archivees.rows[0]?.count ?? 0),
  };
}
