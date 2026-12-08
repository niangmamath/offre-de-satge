import { erreur } from "@/lib/api";
import { etudiantCourant } from "@/lib/etudiants";
import { lireDocument } from "@/lib/cv";
import { normaliserCV } from "@/lib/cv-types";
import { genererPdfLettre } from "@/lib/lettre-pdf";
import { normaliserLettre } from "@/lib/lettre-types";
import { slugifyLibre } from "@/lib/slug";

export const maxDuration = 60;

export async function GET(_req: Request, ctx: RouteContext<"/api/cv/[id]/lettre/pdf">) {
  const e = await etudiantCourant();
  if (!e) return erreur("Non connecté.", 401);
  const { id } = await ctx.params;
  const doc = await lireDocument(e.id, id);
  if (!doc?.lettre || !doc.contenu) return erreur("Lettre introuvable.", 404);
  const cv = normaliserCV(doc.contenu);
  const pdf = await genererPdfLettre(normaliserLettre(doc.lettre), cv, doc.offre_entreprise ?? "");
  const nom = slugifyLibre(`lettre-${cv.identite.nom || "motivation"}-${doc.offre_titre || doc.titre}`).slice(0, 80) || "lettre";
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nom}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
