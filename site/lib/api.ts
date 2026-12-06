import { NextResponse } from "next/server";
import { origineValide } from "./limites";

// Petits utilitaires communs aux routes de l'espace étudiant.

export function erreur(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/** Corps JSON (objet) ou null si invalide. */
export async function lireJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const b = await request.json();
    return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export const chaine = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** null si la requête de modification est acceptable, sinon la réponse d'erreur. */
export function garde(request: Request) {
  return origineValide(request) ? null : erreur("Origine de la requête refusée.", 403);
}
