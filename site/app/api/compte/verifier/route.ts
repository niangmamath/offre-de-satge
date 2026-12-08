import { NextResponse } from "next/server";
import { chaine, erreur, garde, lireJson } from "@/lib/api";
import { normaliserEmail, ouvrirSession, verifierCode } from "@/lib/etudiants";
import { ipDe, limiteAtteinte } from "@/lib/limites";

export async function POST(request: Request) {
  const refus = garde(request);
  if (refus) return refus;
  const b = await lireJson(request);
  if (!b) return erreur("Requête invalide.");
  const email = normaliserEmail(chaine(b.email, 200));
  const code = chaine(b.code, 10);
  if (!email || !/^\d{6}$/.test(code)) return erreur("Code à 6 chiffres requis.");
  if (await limiteAtteinte(`verifier:ip:${ipDe(request)}`, 300, 3600))
    return erreur("Trop de tentatives, réessayez plus tard.", 429);

  const r = await verifierCode(email, code);
  switch (r.status) {
    case "ok":
      await ouvrirSession(r.etudiantId);
      return NextResponse.json({ status: "ok" });
    case "code_incorrect":
      return erreur("Code incorrect.");
    case "code_expire":
      return erreur("Code expiré : demandez-en un nouveau.");
    case "trop_de_tentatives":
      return erreur("Trop de tentatives : demandez un nouveau code.", 429);
    default:
      return erreur("Aucune inscription en cours pour cette adresse.", 404);
  }
}
