import { NextResponse } from "next/server";
import { chaine, erreur, garde, lireJson } from "@/lib/api";
import { motDePasseValide, reinitialiserMotDePasse } from "@/lib/etudiants";
import { ipDe, limiteAtteinte } from "@/lib/limites";

export async function POST(request: Request) {
  const refus = garde(request);
  if (refus) return refus;
  const b = await lireJson(request);
  if (!b) return erreur("Requête invalide.");
  const jeton = chaine(b.jeton, 200);
  const nouveau = typeof b.motDePasse === "string" ? b.motDePasse : "";
  const pb = motDePasseValide(nouveau);
  if (pb) return erreur(pb);
  if (await limiteAtteinte(`reinit:ip:${ipDe(request)}`, 100, 3600))
    return erreur("Trop de tentatives, réessayez plus tard.", 429);
  if (!(await reinitialiserMotDePasse(jeton, nouveau)))
    return erreur("Lien invalide ou expiré : refaites une demande de réinitialisation.", 400);
  return NextResponse.json({ status: "ok" });
}
