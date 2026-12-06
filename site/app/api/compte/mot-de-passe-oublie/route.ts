import { NextResponse } from "next/server";
import { chaine, erreur, garde, lireJson } from "@/lib/api";
import { creerJetonReinitialisation, emailValide, normaliserEmail } from "@/lib/etudiants";
import { envoyerLienReinitialisation } from "@/lib/mails-etudiants";
import { ipDe, limiteAtteinte } from "@/lib/limites";

export async function POST(request: Request) {
  const refus = garde(request);
  if (refus) return refus;
  const b = await lireJson(request);
  const email = normaliserEmail(chaine(b?.email, 200));
  if (!emailValide(email)) return erreur("Adresse email invalide.");
  if (
    (await limiteAtteinte(`reset:${email}`, 3, 3600)) ||
    (await limiteAtteinte(`reset:ip:${ipDe(request)}`, 10, 3600))
  ) {
    return erreur("Trop de demandes, réessayez dans une heure.", 429);
  }
  const jeton = await creerJetonReinitialisation(email);
  if (jeton) {
    try {
      await envoyerLienReinitialisation(email, jeton);
    } catch (e) {
      console.error("[mot-de-passe-oublie] envoi impossible:", e);
      return erreur("Le mail n'a pas pu être envoyé, réessayez dans quelques minutes.", 502);
    }
  }
  // Réponse identique que le compte existe ou non.
  return NextResponse.json({ status: "ok" });
}
