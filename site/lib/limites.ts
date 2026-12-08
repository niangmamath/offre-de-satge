import type { Pool } from "pg";
import { getPool } from "./pg";
import { assurerSchema } from "./schema";

// Limitation de débit partagée entre TOUTES les instances serverless (la
// mémoire d'une instance Vercel n'est pas partagée) : une ligne par
// tentative, comptée sur une fenêtre glissante. Sert à freiner le bourrage
// de mots de passe, le spam d'inscriptions et l'abus de l'IA.
//
// Plafonds PAR IP volontairement larges : sur le Wi-Fi d'une école, des
// centaines d'étudiants partagent la même adresse IP publique. La vraie
// protection contre le bourrage de mots de passe est la limite PAR COMPTE
// (email), plus stricte.
const TABLE_SQL = `
CREATE TABLE IF NOT EXISTS limites_tentatives (
    id BIGSERIAL PRIMARY KEY,
    cle TEXT NOT NULL,
    cree_le TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
const INDEX_SQL =
  "CREATE INDEX IF NOT EXISTS limites_tentatives_cle_idx ON limites_tentatives (cle, cree_le)";

function ensureSchema(pool: Pool) {
  return assurerSchema(pool, "limites", [TABLE_SQL, INDEX_SQL]);
}

/** true si la clé a déjà atteint `max` tentatives dans les `fenetreS`
 * dernières secondes ; sinon enregistre la tentative et renvoie false.
 * En cas de base indisponible, on laisse passer (le service dégradé ne doit
 * pas bloquer un étudiant légitime). */
export async function limiteAtteinte(cle: string, max: number, fenetreS: number): Promise<boolean> {
  const pool = getPool();
  if (!pool) return false;
  try {
    await ensureSchema(pool);
    const { rows } = await pool.query<{ n: string }>(
      "SELECT count(*) AS n FROM limites_tentatives WHERE cle = $1 AND cree_le > now() - ($2 || ' seconds')::interval",
      [cle, String(fenetreS)]
    );
    if (Number(rows[0]?.n ?? 0) >= max) return true;
    await pool.query("INSERT INTO limites_tentatives (cle) VALUES ($1)", [cle]);
    // Nettoyage opportuniste (1 fois sur 50) des lignes de plus de 2 jours.
    if (Math.random() < 0.02) {
      await pool.query("DELETE FROM limites_tentatives WHERE cree_le < now() - interval '2 days'");
    }
    return false;
  } catch (e) {
    console.error("[limites] erreur:", e);
    return false;
  }
}

/** Efface les tentatives d'une clé (ex. après une connexion réussie). */
export async function reinitialiserLimite(cle: string): Promise<void> {
  const pool = getPool();
  if (!pool) return;
  try {
    await ensureSchema(pool);
    await pool.query("DELETE FROM limites_tentatives WHERE cle = $1", [cle]);
  } catch {
    // sans conséquence
  }
}

export function ipDe(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "inconnue";
}

/** Protection CSRF simple pour les routes qui modifient des données :
 * l'en-tête Origin (envoyé par les navigateurs sur les POST/PUT/DELETE)
 * doit correspondre à l'hôte du site. Complète le cookie SameSite=Lax. */
export function origineValide(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // clients sans Origin (ex. curl) : la session reste exigée
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}
