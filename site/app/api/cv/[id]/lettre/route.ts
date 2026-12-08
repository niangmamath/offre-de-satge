import { NextResponse } from "next/server";
import { erreur, garde, lireJson } from "@/lib/api";
import { etudiantCourant } from "@/lib/etudiants";
import { enregistrerLettre, lireDocument } from "@/lib/cv";
import { normaliserCV } from "@/lib/cv-types";
import { genererLettre } from "@/lib/lettre-ia";
import { normaliserLettre } from "@/lib/lettre-types";
import { IAErreur, iaConfiguree } from "@/lib/ia";
import { limiteAtteinte } from "@/lib/limites";
import { statutPremium } from "@/lib/premium";
import { LIMITE_LETTRES_PAR_JOUR } from "@/lib/premium-config";

export const maxDuration = 120;

const UUID = /^[0-9a-f-]{36}$/i;

/** Génère la lettre de motivation d'un CV adapté (Pack Premium). Appel direct :
 * Groq répond en quelques secondes, pas besoin de passer par la file. */
export async function POST(request: Request, ctx: RouteContext<"/api/cv/[id]/lettre">) {
  const refus = garde(request);
  if (refus) return refus;
  const e = await etudiantCourant();
  if (!e) return erreur("Non connecté.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return erreur("Document introuvable.", 404);
  if (!iaConfiguree()) return erreur("Le service d'IA n'est pas encore activé.", 503);

  const statut = await statutPremium(e.id);
  if (!statut.premium)
    return NextResponse.json(
      { error: "La lettre de motivation est incluse dans les offres Essentiel et Illimité.", premiumRequis: true },
      { status: 402 }
    );

  const doc = await lireDocument(e.id, id);
  if (!doc || doc.type !== "adapte" || doc.statut !== "termine" || !doc.contenu)
    return erreur("La lettre se génère à partir d'un CV adapté terminé.", 404);
  if (await limiteAtteinte(`lettre:${e.id}`, LIMITE_LETTRES_PAR_JOUR, 86_400))
    return erreur(`Limite de ${LIMITE_LETTRES_PAR_JOUR} lettres par jour atteinte, réessayez demain.`, 429);

  const source = {
    titre: doc.offre_titre ?? "",
    entreprise: doc.offre_entreprise ?? "",
    texte: doc.offre_texte ?? "",
  };
  const cv = normaliserCV(doc.contenu);
  try {
    let lettre;
    try {
      lettre = await genererLettre(cv, source);
    } catch (err) {
      // Groq saturé pour quelques secondes : on patiente une fois plutôt que
      // de renvoyer une erreur à l'étudiant.
      if (!(err instanceof IAErreur) || err.attenteS === null || err.attenteS > 40) throw err;
      await new Promise((r) => setTimeout(r, (err.attenteS ?? 0) * 1000 + 1000));
      lettre = await genererLettre(cv, source);
    }
    if (!lettre.paragraphes.length) return erreur("La génération a échoué, réessayez.", 502);
    await enregistrerLettre(e.id, id, lettre);
    return NextResponse.json({ lettre });
  } catch (err) {
    if (err instanceof IAErreur && err.attenteS !== null)
      return erreur(`Le service d'IA est très sollicité : réessayez dans ${err.attenteS} secondes.`, 503);
    console.error("[lettre]", err instanceof Error ? err.message : err);
    return erreur("La génération a échoué, réessayez dans un instant.", 502);
  }
}

/** Enregistre les modifications de l'étudiant. */
export async function PUT(request: Request, ctx: RouteContext<"/api/cv/[id]/lettre">) {
  const refus = garde(request);
  if (refus) return refus;
  const e = await etudiantCourant();
  if (!e) return erreur("Non connecté.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return erreur("Document introuvable.", 404);
  const b = await lireJson(request);
  if (!b?.lettre) return erreur("Lettre invalide.");
  const ok = await enregistrerLettre(e.id, id, normaliserLettre(b.lettre));
  return ok ? NextResponse.json({ status: "ok" }) : erreur("Document introuvable.", 404);
}
