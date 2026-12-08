import { NextResponse } from "next/server";
import { erreur } from "@/lib/api";
import { etudiantCourant } from "@/lib/etudiants";
import { lireDocument } from "@/lib/cv";
import { normaliserCV } from "@/lib/cv-types";
import { offresPourRecommandation } from "@/lib/recommandations";
import { profilDepuisCV, recommander } from "@/lib/reco-score";
import { DOMAINES_NEWSLETTER } from "@/lib/newsletter-domaines";

const UUID = /^[0-9a-f-]{36}$/i;

/** Offres du site classées selon le CV choisi, filtrées par domaines, ville
 * et recherche libre. GET /api/offres/recommandations?baseId=&domaines=a,b&ville=&q= */
export async function GET(request: Request) {
  const e = await etudiantCourant();
  if (!e) return erreur("Non connecté.", 401);
  const sp = new URL(request.url).searchParams;

  const baseId = sp.get("baseId") ?? "";
  let profil = null;
  if (UUID.test(baseId)) {
    const doc = await lireDocument(e.id, baseId);
    if (doc?.contenu) profil = profilDepuisCV(normaliserCV(doc.contenu));
  }
  const domaines = (sp.get("domaines") ?? "")
    .split(",")
    .filter((d) => DOMAINES_NEWSLETTER.includes(d));

  const offres = recommander(await offresPourRecommandation(), profil, {
    domaines,
    ville: (sp.get("ville") ?? "").slice(0, 80),
    recherche: (sp.get("q") ?? "").slice(0, 100),
  });
  return NextResponse.json({ offres }, { headers: { "Cache-Control": "no-store" } });
}
