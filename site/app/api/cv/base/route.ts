import { NextResponse, after } from "next/server";
import { erreur, garde } from "@/lib/api";
import { etudiantCourant } from "@/lib/etudiants";
import { creerBase, traiterFile } from "@/lib/cv";
import { iaConfiguree } from "@/lib/ia";

// Le traitement IA tourne après la réponse (after) : il dispose de la durée
// maximale de la fonction (300 s sur Vercel), l'étudiant n'attend pas.
export const maxDuration = 300;

const PDF_MAX = 4 * 1024 * 1024; // sous la limite de 4,5 Mo des requêtes Vercel
const TEXTE_MIN = 150;
const TEXTE_MAX = 20_000;

export async function POST(request: Request) {
  const refus = garde(request);
  if (refus) return refus;
  const e = await etudiantCourant();
  if (!e) return erreur("Connectez-vous pour continuer.", 401);
  if (!iaConfiguree()) return erreur("Le service d'IA n'est pas encore activé.", 503);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return erreur("Requête invalide.");
  }
  const titre = (String(form.get("titre") ?? "").trim() || "Mon CV").slice(0, 200);
  const fichier = form.get("fichier");
  const texte = String(form.get("texte") ?? "").trim();

  let source: { titre: string; texte?: string; pdf?: Buffer };
  if (fichier instanceof File && fichier.size > 0) {
    if (fichier.size > PDF_MAX) return erreur("PDF trop volumineux (4 Mo maximum).");
    const pdf = Buffer.from(await fichier.arrayBuffer());
    // Vérifie la signature du fichier, pas seulement son extension.
    if (pdf.subarray(0, 5).toString("latin1") !== "%PDF-") return erreur("Le fichier doit être un PDF.");
    source = { titre, pdf };
  } else if (texte.length >= TEXTE_MIN) {
    source = { titre, texte: texte.slice(0, TEXTE_MAX) };
  } else {
    return erreur(`Déposez un PDF ou collez le texte de votre CV (au moins ${TEXTE_MIN} caractères).`);
  }

  const r = await creerBase(e.id, source);
  if ("refus" in r) return erreur(r.refus, 429);
  after(() => traiterFile());
  return NextResponse.json({ id: r.id });
}
