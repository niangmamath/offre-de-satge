import { NextResponse } from "next/server";
import { erreur, garde, lireJson } from "@/lib/api";
import { etudiantCourant, fermerSession, supprimerCompte } from "@/lib/etudiants";
import { limiteAtteinte } from "@/lib/limites";

export async function POST(request: Request) {
  const refus = garde(request);
  if (refus) return refus;
  const e = await etudiantCourant();
  if (!e) return erreur("Non connecté.", 401);
  const b = await lireJson(request);
  const motDePasse = typeof b?.motDePasse === "string" ? b.motDePasse : "";
  if (await limiteAtteinte(`supprimer:${e.id}`, 5, 900))
    return erreur("Trop de tentatives, réessayez dans 15 minutes.", 429);
  if (!(await supprimerCompte(e.id, motDePasse))) return erreur("Mot de passe incorrect.", 401);
  await fermerSession();
  return NextResponse.json({ status: "ok" });
}
