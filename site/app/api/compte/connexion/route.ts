import { NextResponse } from "next/server";
import { chaine, erreur, garde, lireJson } from "@/lib/api";
import { authentifier, normaliserEmail, ouvrirSession } from "@/lib/etudiants";
import { ipDe, limiteAtteinte, reinitialiserLimite } from "@/lib/limites";

export async function POST(request: Request) {
  const refus = garde(request);
  if (refus) return refus;
  const b = await lireJson(request);
  if (!b) return erreur("Requête invalide.");
  const email = normaliserEmail(chaine(b.email, 200));
  const motDePasse = typeof b.motDePasse === "string" ? b.motDePasse.slice(0, 200) : "";
  if (!email || !motDePasse) return erreur("Email et mot de passe requis.");

  // Deux compteurs : par adresse (attaque ciblée) et par IP (attaque large).
  const cleEmail = `connexion:email:${email}`;
  if (
    (await limiteAtteinte(cleEmail, 8, 900)) ||
    (await limiteAtteinte(`connexion:ip:${ipDe(request)}`, 300, 900))
  ) {
    return erreur("Trop de tentatives de connexion. Réessayez dans 15 minutes.", 429);
  }

  const r = await authentifier(email, motDePasse);
  if (r.status === "identifiants_invalides") return erreur("Email ou mot de passe incorrect.", 401);
  if (r.status === "non_verifie")
    return NextResponse.json(
      { error: "Adresse non confirmée : saisissez le code reçu par email.", non_verifie: true },
      { status: 403 }
    );
  await reinitialiserLimite(cleEmail);
  await ouvrirSession(r.etudiantId);
  return NextResponse.json({ status: "ok" });
}
