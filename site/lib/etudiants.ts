import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from "crypto";
import { promisify } from "util";
import type { Pool } from "pg";
import { cookies } from "next/headers";
import { getPool } from "./pg";
import { assurerSchema } from "./schema";

// Comptes étudiants (espace "Adapter mon CV"). Mots de passe hachés avec
// scrypt (sel aléatoire, comparaison en temps constant), codes et jetons
// stockés uniquement sous forme de hash SHA-256 : une fuite de la base ne
// donne ni les mots de passe, ni de session ou de lien de réinitialisation
// utilisables.

const scryptAsync = promisify(scrypt) as (
  pwd: string,
  salt: Buffer,
  keylen: number,
  opts: { N: number; r: number; p: number; maxmem: number }
) => Promise<Buffer>;

const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const COOKIE = "etudiant_session";
const SESSION_JOURS = 30;
const CODE_MINUTES = 15;
const CODE_TENTATIVES_MAX = 5;
const RESET_MINUTES = 60;
export const MOT_DE_PASSE_MIN = 8;

const TABLES_SQL = [
  `CREATE TABLE IF NOT EXISTS etudiants (
      id UUID PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      nom TEXT,
      mot_de_passe TEXT NOT NULL,
      email_verifie BOOLEAN NOT NULL DEFAULT FALSE,
      code_hash TEXT,
      code_expire TIMESTAMPTZ,
      code_tentatives INTEGER NOT NULL DEFAULT 0,
      reset_hash TEXT,
      reset_expire TIMESTAMPTZ,
      consentement_le TIMESTAMPTZ,
      cree_le TIMESTAMPTZ NOT NULL DEFAULT now(),
      derniere_connexion TIMESTAMPTZ
   )`,
  `CREATE TABLE IF NOT EXISTS etudiant_sessions (
      token_hash TEXT PRIMARY KEY,
      etudiant_id UUID NOT NULL REFERENCES etudiants(id) ON DELETE CASCADE,
      expire_le TIMESTAMPTZ NOT NULL,
      cree_le TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  "CREATE INDEX IF NOT EXISTS etudiant_sessions_etudiant_idx ON etudiant_sessions (etudiant_id)",
  // Préférences pour les offres recommandées (page « Adapter mon CV »).
  "ALTER TABLE etudiants ADD COLUMN IF NOT EXISTS pref_domaines TEXT[] NOT NULL DEFAULT '{}'",
  "ALTER TABLE etudiants ADD COLUMN IF NOT EXISTS pref_ville TEXT NOT NULL DEFAULT ''",
];

export function ensureSchemaEtudiants(pool: Pool) {
  return assurerSchema(pool, "etudiants", TABLES_SQL);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normaliserEmail(email: string): string {
  return (email || "").trim().toLowerCase();
}

export function emailValide(email: string): boolean {
  return EMAIL_RE.test(email) && email.length <= 200;
}

function sha256(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}

export async function hacherMotDePasse(motDePasse: string): Promise<string> {
  const sel = randomBytes(16);
  const hash = await scryptAsync(motDePasse, sel, 64, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${sel.toString("base64")}$${hash.toString("base64")}`;
}

export async function verifierMotDePasse(motDePasse: string, stocke: string): Promise<boolean> {
  const [algo, n, r, p, selB64, hashB64] = (stocke || "").split("$");
  if (algo !== "scrypt" || !selB64 || !hashB64) return false;
  const attendu = Buffer.from(hashB64, "base64");
  const calcule = await scryptAsync(motDePasse, Buffer.from(selB64, "base64"), attendu.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
    maxmem: SCRYPT.maxmem,
  });
  return calcule.length === attendu.length && timingSafeEqual(calcule, attendu);
}

/** Hash factice pour que "email inconnu" prenne le même temps que "mauvais
 * mot de passe" (ne pas révéler quelles adresses ont un compte). */
const HASH_FACTICE =
  "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$" + Buffer.alloc(64).toString("base64");

export function motDePasseValide(m: string): string | null {
  if (!m || m.length < MOT_DE_PASSE_MIN) return `Le mot de passe doit faire au moins ${MOT_DE_PASSE_MIN} caractères.`;
  if (m.length > 200) return "Mot de passe trop long.";
  return null;
}

function genererCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

// --- Inscription / vérification ------------------------------------------

export type InscriptionResult =
  | { status: "code_envoye"; code: string }
  | { status: "deja_inscrit" }
  | { status: "erreur"; message: string };

/** Crée le compte (non vérifié) ou, si l'adresse existe sans avoir été
 * vérifiée, remplace mot de passe et code (l'étudiant recommence). */
export async function inscrire(
  emailBrut: string,
  motDePasse: string,
  nom: string
): Promise<InscriptionResult> {
  const pool = getPool();
  if (!pool) return { status: "erreur", message: "Service indisponible, réessayez plus tard." };
  await ensureSchemaEtudiants(pool);
  const email = normaliserEmail(emailBrut);
  const hash = await hacherMotDePasse(motDePasse);
  const code = genererCode();
  const expire = new Date(Date.now() + CODE_MINUTES * 60_000);

  const existant = await pool.query<{ id: string; email_verifie: boolean }>(
    "SELECT id, email_verifie FROM etudiants WHERE email = $1",
    [email]
  );
  if (existant.rows[0]?.email_verifie) return { status: "deja_inscrit" };

  if (existant.rows[0]) {
    await pool.query(
      `UPDATE etudiants SET mot_de_passe = $2, nom = $3, code_hash = $4, code_expire = $5,
              code_tentatives = 0, consentement_le = now() WHERE id = $1`,
      [existant.rows[0].id, hash, nom || null, sha256(code), expire]
    );
  } else {
    await pool.query(
      `INSERT INTO etudiants (id, email, nom, mot_de_passe, code_hash, code_expire, consentement_le)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, now())`,
      [email, nom || null, hash, sha256(code), expire]
    );
  }
  return { status: "code_envoye", code };
}

/** Nouveau code pour un compte non vérifié (null si inexistant ou déjà vérifié). */
export async function nouveauCode(emailBrut: string): Promise<string | null> {
  const pool = getPool();
  if (!pool) return null;
  await ensureSchemaEtudiants(pool);
  const code = genererCode();
  const res = await pool.query(
    `UPDATE etudiants SET code_hash = $2, code_expire = $3, code_tentatives = 0
     WHERE email = $1 AND email_verifie = FALSE`,
    [normaliserEmail(emailBrut), sha256(code), new Date(Date.now() + CODE_MINUTES * 60_000)]
  );
  return (res.rowCount ?? 0) > 0 ? code : null;
}

export type VerificationResult =
  | { status: "ok"; etudiantId: string }
  | { status: "code_incorrect" | "code_expire" | "trop_de_tentatives" | "introuvable" };

export async function verifierCode(emailBrut: string, code: string): Promise<VerificationResult> {
  const pool = getPool();
  if (!pool) return { status: "introuvable" };
  await ensureSchemaEtudiants(pool);
  const { rows } = await pool.query<{
    id: string;
    email_verifie: boolean;
    code_hash: string | null;
    code_expire: string | null;
    code_tentatives: number;
  }>(
    "SELECT id, email_verifie, code_hash, code_expire, code_tentatives FROM etudiants WHERE email = $1",
    [normaliserEmail(emailBrut)]
  );
  const e = rows[0];
  if (!e) return { status: "introuvable" };
  if (e.email_verifie) return { status: "ok", etudiantId: e.id };
  if (e.code_tentatives >= CODE_TENTATIVES_MAX) return { status: "trop_de_tentatives" };
  if (!e.code_hash || !e.code_expire || new Date(e.code_expire) < new Date()) return { status: "code_expire" };
  const ok = timingSafeEqual(Buffer.from(sha256((code || "").trim())), Buffer.from(e.code_hash));
  if (!ok) {
    await pool.query("UPDATE etudiants SET code_tentatives = code_tentatives + 1 WHERE id = $1", [e.id]);
    return { status: "code_incorrect" };
  }
  await pool.query(
    "UPDATE etudiants SET email_verifie = TRUE, code_hash = NULL, code_expire = NULL WHERE id = $1",
    [e.id]
  );
  return { status: "ok", etudiantId: e.id };
}

// --- Connexion / sessions -------------------------------------------------

export type ConnexionResult =
  | { status: "ok"; etudiantId: string }
  | { status: "identifiants_invalides" }
  | { status: "non_verifie" };

export async function authentifier(emailBrut: string, motDePasse: string): Promise<ConnexionResult> {
  const pool = getPool();
  if (!pool) return { status: "identifiants_invalides" };
  await ensureSchemaEtudiants(pool);
  const { rows } = await pool.query<{ id: string; mot_de_passe: string; email_verifie: boolean }>(
    "SELECT id, mot_de_passe, email_verifie FROM etudiants WHERE email = $1",
    [normaliserEmail(emailBrut)]
  );
  const e = rows[0];
  const ok = await verifierMotDePasse(motDePasse, e?.mot_de_passe ?? HASH_FACTICE);
  if (!e || !ok) return { status: "identifiants_invalides" };
  if (!e.email_verifie) return { status: "non_verifie" };
  return { status: "ok", etudiantId: e.id };
}

/** Crée une session et pose le cookie (à appeler depuis une Route Handler). */
export async function ouvrirSession(etudiantId: string): Promise<void> {
  const pool = getPool();
  if (!pool) throw new Error("base indisponible");
  await ensureSchemaEtudiants(pool);
  const token = randomBytes(32).toString("base64url");
  const expire = new Date(Date.now() + SESSION_JOURS * 86_400_000);
  await pool.query(
    "INSERT INTO etudiant_sessions (token_hash, etudiant_id, expire_le) VALUES ($1, $2, $3)",
    [sha256(token), etudiantId, expire]
  );
  await pool.query("UPDATE etudiants SET derniere_connexion = now() WHERE id = $1", [etudiantId]);
  // Ménage opportuniste des sessions expirées.
  if (Math.random() < 0.05) await pool.query("DELETE FROM etudiant_sessions WHERE expire_le < now()");
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_JOURS * 86_400,
  });
}

export async function fermerSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    const pool = getPool();
    if (pool) {
      await ensureSchemaEtudiants(pool);
      await pool.query("DELETE FROM etudiant_sessions WHERE token_hash = $1", [sha256(token)]);
    }
  }
  jar.delete(COOKIE);
}

export type Etudiant = { id: string; email: string; nom: string | null };

/** Étudiant connecté sur la requête courante, ou null. */
export async function etudiantCourant(): Promise<Etudiant | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const pool = getPool();
  if (!pool) return null;
  await ensureSchemaEtudiants(pool);
  const { rows } = await pool.query<Etudiant>(
    `SELECT e.id, e.email, e.nom FROM etudiant_sessions s
     JOIN etudiants e ON e.id = s.etudiant_id
     WHERE s.token_hash = $1 AND s.expire_le > now()`,
    [sha256(token)]
  );
  return rows[0] ?? null;
}

// --- Mot de passe oublié / changement / suppression -----------------------

/** Jeton de réinitialisation (null si l'adresse n'a pas de compte vérifié :
 * l'appelant répond pareil dans les deux cas). */
export async function creerJetonReinitialisation(emailBrut: string): Promise<string | null> {
  const pool = getPool();
  if (!pool) return null;
  await ensureSchemaEtudiants(pool);
  const jeton = randomBytes(32).toString("base64url");
  const res = await pool.query(
    "UPDATE etudiants SET reset_hash = $2, reset_expire = $3 WHERE email = $1 AND email_verifie = TRUE",
    [normaliserEmail(emailBrut), sha256(jeton), new Date(Date.now() + RESET_MINUTES * 60_000)]
  );
  return (res.rowCount ?? 0) > 0 ? jeton : null;
}

export async function reinitialiserMotDePasse(jeton: string, nouveau: string): Promise<boolean> {
  const pool = getPool();
  if (!pool || !jeton) return false;
  await ensureSchemaEtudiants(pool);
  const hash = await hacherMotDePasse(nouveau);
  const { rows } = await pool.query<{ id: string }>(
    `UPDATE etudiants SET mot_de_passe = $2, reset_hash = NULL, reset_expire = NULL
     WHERE reset_hash = $1 AND reset_expire > now() RETURNING id`,
    [sha256(jeton), hash]
  );
  if (!rows[0]) return false;
  // Toutes les sessions existantes sont révoquées (un voleur de session perd l'accès).
  await pool.query("DELETE FROM etudiant_sessions WHERE etudiant_id = $1", [rows[0].id]);
  return true;
}

export async function changerMotDePasse(
  etudiantId: string,
  actuel: string,
  nouveau: string
): Promise<boolean> {
  const pool = getPool();
  if (!pool) return false;
  const { rows } = await pool.query<{ mot_de_passe: string }>(
    "SELECT mot_de_passe FROM etudiants WHERE id = $1",
    [etudiantId]
  );
  if (!rows[0] || !(await verifierMotDePasse(actuel, rows[0].mot_de_passe))) return false;
  await pool.query("UPDATE etudiants SET mot_de_passe = $2 WHERE id = $1", [
    etudiantId,
    await hacherMotDePasse(nouveau),
  ]);
  return true;
}

/** Supprime le compte ET toutes ses données (sessions, CV : ON DELETE CASCADE). */
export async function supprimerCompte(etudiantId: string, motDePasse: string): Promise<boolean> {
  const pool = getPool();
  if (!pool) return false;
  const { rows } = await pool.query<{ mot_de_passe: string }>(
    "SELECT mot_de_passe FROM etudiants WHERE id = $1",
    [etudiantId]
  );
  if (!rows[0] || !(await verifierMotDePasse(motDePasse, rows[0].mot_de_passe))) return false;
  await pool.query("DELETE FROM etudiants WHERE id = $1", [etudiantId]);
  return true;
}

// --- Préférences d'offres ---------------------------------------------------

export type Preferences = { domaines: string[]; ville: string };

export async function lirePreferences(etudiantId: string): Promise<Preferences> {
  const pool = getPool();
  if (!pool) return { domaines: [], ville: "" };
  await ensureSchemaEtudiants(pool);
  const { rows } = await pool.query<{ pref_domaines: string[]; pref_ville: string }>(
    "SELECT pref_domaines, pref_ville FROM etudiants WHERE id = $1",
    [etudiantId]
  );
  return { domaines: rows[0]?.pref_domaines ?? [], ville: rows[0]?.pref_ville ?? "" };
}

export async function enregistrerPreferences(etudiantId: string, prefs: Preferences): Promise<void> {
  const pool = getPool();
  if (!pool) return;
  await ensureSchemaEtudiants(pool);
  await pool.query("UPDATE etudiants SET pref_domaines = $2, pref_ville = $3 WHERE id = $1", [
    etudiantId,
    prefs.domaines,
    prefs.ville,
  ]);
}
