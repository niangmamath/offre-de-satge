import { NextResponse } from "next/server";
import { estAuthentifie } from "@/lib/admin";
import { lireContenuAdmin } from "@/lib/cv";
import { genererPdfCV } from "@/lib/cv-pdf";
import { normaliserCV } from "@/lib/cv-types";
import { slugifyLibre } from "@/lib/slug";

export const maxDuration = 60;

/** PDF du CV d'un étudiant, pour postuler en son nom (service de candidatures). */
export async function GET(_req: Request, ctx: RouteContext<"/api/admin/cv/[id]/pdf">) {
  if (!(await estAuthentifie())) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "CV introuvable" }, { status: 404 });
  const doc = await lireContenuAdmin(id);
  if (!doc) return NextResponse.json({ error: "CV introuvable" }, { status: 404 });
  const cv = normaliserCV(doc.contenu);
  const pdf = await genererPdfCV(cv);
  const nom = slugifyLibre(`cv-${cv.identite.nom || "etudiant"}`).slice(0, 80) || "cv";
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nom}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
