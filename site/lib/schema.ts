import { createHash } from "crypto";
import type { Pool } from "pg";

// Création / mise à jour des tables, UNE seule fois par version.
//
// Avant : chaque démarrage d'instance (et pour la newsletter, chaque appel)
// relançait ses ALTER TABLE ... IF NOT EXISTS. Même quand la colonne existe,
// ALTER TABLE prend un verrou exclusif sur la table : sous forte affluence,
// ces verrous s'empilaient derrière les requêtes en cours et bloquaient tout
// le monde.
//
// Maintenant : la table schema_versions retient l'empreinte des instructions
// déjà appliquées. Un démarrage d'instance ne fait plus qu'un SELECT ; les
// instructions ne sont rejouées que si elles ont changé (nouveau déploiement),
// par une seule instance à la fois (verrou consultatif PostgreSQL).

const prets = new Set<string>();
const enCours = new Map<string, Promise<void>>();

const TABLE_VERSIONS = `CREATE TABLE IF NOT EXISTS schema_versions (
    nom TEXT PRIMARY KEY,
    version TEXT NOT NULL,
    maj_le TIMESTAMPTZ NOT NULL DEFAULT now()
)`;

async function versionEnBase(pool: Pool, nom: string): Promise<string | null> {
  try {
    const { rows } = await pool.query<{ version: string }>("SELECT version FROM schema_versions WHERE nom = $1", [nom]);
    return rows[0]?.version ?? null;
  } catch (e) {
    if ((e as { code?: string }).code === "42P01") {
      await pool.query(TABLE_VERSIONS); // première exécution : table absente
      return null;
    }
    throw e;
  }
}

async function appliquer(pool: Pool, nom: string, instructions: string[]): Promise<void> {
  const version = createHash("sha256").update(instructions.join(";\n")).digest("hex").slice(0, 16);
  if ((await versionEnBase(pool, nom)) === version) return;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Une seule instance migre ; les autres attendent puis constatent que c'est fait.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`schema:${nom}`]);
    const { rows } = await client.query<{ version: string }>(
      "SELECT version FROM schema_versions WHERE nom = $1",
      [nom]
    );
    if (rows[0]?.version !== version) {
      for (const q of instructions) await client.query(q);
      await client.query(
        `INSERT INTO schema_versions (nom, version) VALUES ($1, $2)
         ON CONFLICT (nom) DO UPDATE SET version = EXCLUDED.version, maj_le = now()`,
        [nom, version]
      );
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** Garantit que les instructions `instructions` du module `nom` ont été
 * appliquées. Coût après la première fois : rien (mémoire de l'instance). */
export function assurerSchema(pool: Pool, nom: string, instructions: string[]): Promise<void> {
  if (prets.has(nom)) return Promise.resolve();
  let p = enCours.get(nom);
  if (!p) {
    p = appliquer(pool, nom, instructions)
      .then(() => {
        prets.add(nom);
      })
      .finally(() => enCours.delete(nom));
    enCours.set(nom, p);
  }
  return p;
}
