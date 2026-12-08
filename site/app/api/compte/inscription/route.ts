import { NextResponse } from "next/server";
import { chaine, erreur, garde, lireJson } from "@/lib/api";
import { emailValide, inscrire, motDePasseValide, normaliserEmail } from "@/lib/etudiants";
import { envoyerCodeVerification } from "@/lib/mails-etudiants";
import { ipDe, limiteAtteinte } from "@/lib/limites";

export async function POST(request: Request) {
  const refus = garde(request);
  if (refus) return refus;
  const b = await lireJson(request);
  if (!b) return erreur("Requête invalide.");
  if (b.site_web) return NextResponse.json({ status: "code_envoye" }); // piège à robots

  const email = normaliserEmail(chaine(b.email, 200));
  const motDePasse = typeof b.motDePasse === "string" ? b.motDePasse : "";
  const nom = chaine(b.nom, 120);
  if (!emailValide(email)) return erreur("Adresse email invalide.");
  const pb = motDePasseValide(motDePasse);
  if (pb) return erreur(pb);
  if (b.consentement !== true)
    return erreur("Vous devez accepter le traitement de vos données pour créer un compte.");

  if (await limiteAtteinte(`inscription:ip:${ipDe(request)}`, 60, 3600))
    return erreur("Trop d'inscriptions depuis cette connexion, réessayez dans une heure.", 429);

  const r = await inscrire(email, motDePasse, nom);
  if (r.status === "erreur") return erreur(r.message, 503);
  if (r.status === "deja_inscrit")
    return erreur("Un compte existe déjà avec cette adresse. Connectez-vous ou utilisez « Mot de passe oublié ».", 409);
  try {
    await envoyerCodeVerification(email, r.code);
  } catch (e) {
    console.error("[inscription] envoi du code impossible:", e);
    return erreur("Compte créé, mais le code n'a pas pu être envoyé. Réessayez dans quelques minutes.", 502);
  }
  return NextResponse.json({ status: "code_envoye" });
}
