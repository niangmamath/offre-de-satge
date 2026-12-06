import { NextResponse } from "next/server";
import { erreur, garde, lireJson } from "@/lib/api";
import { changerMotDePasse, etudiantCourant, motDePasseValide } from "@/lib/etudiants";
import { limiteAtteinte } from "@/lib/limites";

export async function POST(request: Request) {
  const refus = garde(request);
  if (refus) return refus;
  const e = await etudiantCourant();
  if (!e) return erreur("Non connecté.", 401);
  const b = await lireJson(request);
  if (!b) return erreur("Requête invalide.");
  const actuel = typeof b.actuel === "string" ? b.actuel : "";
  const nouveau = typeof b.nouveau === "string" ? b.nouveau : "";
  const pb = motDePasseValide(nouveau);
  if (pb) return erreur(pb);
  if (await limiteAtteinte(`changer-mdp:${e.id}`, 8, 900))
    return erreur("Trop de tentatives, réessayez dans 15 minutes.", 429);
  if (!(await changerMotDePasse(e.id, actuel, nouveau))) return erreur("Mot de passe actuel incorrect.", 401);
  return NextResponse.json({ status: "ok" });
}
