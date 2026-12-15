import { NextResponse } from "next/server";
import { estAuthentifie } from "@/lib/admin";
import { origineValide } from "@/lib/limites";
import { getPool } from "@/lib/pg";

const UUID = /^[0-9a-f-]{36}$/i;

/** Validation manuelle de l'email d'un étudiant (code de vérification jamais
 * reçu, souvent filtré par une messagerie d'école). */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!origineValide(request)) return NextResponse.json({ error: "Origine refusée" }, { status: 403 });
  if (!(await estAuthentifie())) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Identifiant invalide" }, { status: 400 });
  const pool = getPool();
  if (!pool) return NextResponse.json({ error: "Base indisponible" }, { status: 503 });
  const r = await pool.query(
    `UPDATE etudiants SET email_verifie = TRUE, code_hash = NULL, code_expire = NULL, code_tentatives = 0
     WHERE id = $1 RETURNING id`,
    [id]
  );
  if (!r.rowCount) return NextResponse.json({ error: "Étudiant introuvable" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
