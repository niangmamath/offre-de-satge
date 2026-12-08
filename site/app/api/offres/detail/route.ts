import { NextResponse } from "next/server";
import { erreur } from "@/lib/api";
import { etudiantCourant } from "@/lib/etudiants";
import { getOffreBySlug } from "@/lib/db";

/** Description complète d'une offre du site, pour la pré-remplir dans le
 * formulaire d'adaptation. GET /api/offres/detail?slug= */
export async function GET(request: Request) {
  const e = await etudiantCourant();
  if (!e) return erreur("Non connecté.", 401);
  const slug = (new URL(request.url).searchParams.get("slug") ?? "").slice(0, 200);
  const o = slug ? await getOffreBySlug(slug) : null;
  if (!o || o.archivee) return erreur("Cette offre n'est plus disponible.", 404);
  return NextResponse.json(
    {
      slug: o.slug,
      poste: o.poste,
      entite: o.entite,
      ville: o.ville,
      domaine: o.domaine,
      texte: (o.texte || o.description || "").trim(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
