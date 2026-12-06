import { erreur } from "@/lib/api";
import { etudiantCourant } from "@/lib/etudiants";
import { lireDocument } from "@/lib/cv";
import { genererPdfCV } from "@/lib/cv-pdf";
import { normaliserCV } from "@/lib/cv-types";
import { slugifyLibre } from "@/lib/slug";

export const maxDuration = 60;

export async function GET(_req: Request, ctx: RouteContext<"/api/cv/[id]/pdf">) {
  const e = await etudiantCourant();
  if (!e) return erreur("Non connecté.", 401);
  const { id } = await ctx.params;
  const doc = await lireDocument(e.id, id);
  if (!doc || doc.statut !== "termine" || !doc.contenu) return erreur("CV introuvable ou pas encore prêt.", 404);
  const cv = normaliserCV(doc.contenu);
  const pdf = await genererPdfCV(cv);
  const nom = slugifyLibre(`cv-${cv.identite.nom || "etudiant"}-${doc.offre_titre || doc.titre}`).slice(0, 80) || "cv";
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nom}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
