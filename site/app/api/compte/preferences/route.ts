import { NextResponse } from "next/server";
import { chaine, erreur, garde, lireJson } from "@/lib/api";
import { enregistrerPreferences, etudiantCourant } from "@/lib/etudiants";
import { DOMAINES_NEWSLETTER } from "@/lib/newsletter-domaines";

/** Domaines et ville préférés de l'étudiant (offres recommandées). */
export async function PUT(request: Request) {
  const refus = garde(request);
  if (refus) return refus;
  const e = await etudiantCourant();
  if (!e) return erreur("Non connecté.", 401);
  const b = await lireJson(request);
  if (!b) return erreur("Requête invalide.");
  const domaines = Array.isArray(b.domaines)
    ? [...new Set(b.domaines.filter((d): d is string => typeof d === "string" && DOMAINES_NEWSLETTER.includes(d)))]
    : [];
  await enregistrerPreferences(e.id, { domaines, ville: chaine(b.ville, 80) });
  return NextResponse.json({ status: "ok" });
}
