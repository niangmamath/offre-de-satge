import { NextResponse, after } from "next/server";
import { chaine, erreur, garde, lireJson } from "@/lib/api";
import { etudiantCourant } from "@/lib/etudiants";
import { creerAdaptation, traiterFile } from "@/lib/cv";
import { getOffreBySlug } from "@/lib/db";
import { iaConfiguree } from "@/lib/ia";

export const maxDuration = 300;

const DESCRIPTION_MIN = 100;
const DESCRIPTION_MAX = 15_000;

/** Adapte un CV de base à une offre du site (offreSlug) OU à une offre
 * collée par l'étudiant (titre, entreprise, description). */
export async function POST(request: Request) {
  const refus = garde(request);
  if (refus) return refus;
  const e = await etudiantCourant();
  if (!e) return erreur("Connectez-vous pour continuer.", 401);
  if (!iaConfiguree()) return erreur("Le service d'IA n'est pas encore activé.", 503);
  const b = await lireJson(request);
  if (!b) return erreur("Requête invalide.");

  const baseId = chaine(b.baseId, 60);
  if (!/^[0-9a-f-]{36}$/i.test(baseId)) return erreur("Choisissez un CV de base.");

  let offre: { slug: string | null; titre: string; entreprise: string; texte: string };
  const slug = chaine(b.offreSlug, 200);
  if (slug) {
    const o = await getOffreBySlug(slug);
    if (!o) return erreur("Offre introuvable.", 404);
    const texte = o.texte || o.description || "";
    if (texte.length < DESCRIPTION_MIN)
      return erreur("La description de cette offre est trop courte : collez-la depuis l'annonce d'origine.");
    offre = { slug: o.slug, titre: o.poste, entreprise: o.entite ?? "", texte };
  } else {
    const titre = chaine(b.titre, 200);
    const texte = chaine(b.description, DESCRIPTION_MAX);
    if (!titre) return erreur("Indiquez l'intitulé du poste.");
    if (texte.length < DESCRIPTION_MIN)
      return erreur(`Collez la description complète de l'offre (au moins ${DESCRIPTION_MIN} caractères).`);
    offre = { slug: null, titre, entreprise: chaine(b.entreprise, 200), texte };
  }

  const r = await creerAdaptation(e.id, baseId, offre);
  if ("refus" in r)
    return r.premiumRequis
      ? NextResponse.json({ error: r.refus, premiumRequis: true }, { status: 402 })
      : erreur(r.refus, 429);
  after(() => traiterFile());
  return NextResponse.json({ id: r.id });
}
