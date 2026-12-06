import { NextResponse } from "next/server";
import { chaine, erreur, garde, lireJson } from "@/lib/api";
import { emailValide, normaliserEmail, nouveauCode } from "@/lib/etudiants";
import { envoyerCodeVerification } from "@/lib/mails-etudiants";
import { limiteAtteinte } from "@/lib/limites";

export async function POST(request: Request) {
  const refus = garde(request);
  if (refus) return refus;
  const b = await lireJson(request);
  const email = normaliserEmail(chaine(b?.email, 200));
  if (!emailValide(email)) return erreur("Adresse email invalide.");
  if (await limiteAtteinte(`renvoi:${email}`, 4, 3600))
    return erreur("Trop de codes demandés, réessayez dans une heure.", 429);
  const code = await nouveauCode(email);
  if (code) {
    try {
      await envoyerCodeVerification(email, code);
    } catch (e) {
      console.error("[renvoyer-code] envoi impossible:", e);
      return erreur("Le code n'a pas pu être envoyé, réessayez dans quelques minutes.", 502);
    }
  }
  // Même réponse que l'adresse existe ou non (ne pas révéler les comptes).
  return NextResponse.json({ status: "ok" });
}
