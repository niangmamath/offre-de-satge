import { NextResponse } from "next/server";
import { estAuthentifie } from "@/lib/admin";
import { origineValide } from "@/lib/limites";
import { accorderPremium, retirerPremium } from "@/lib/premium";
import { marquerFinSansEmail } from "@/lib/relances";
import { envoyerActivationPremium } from "@/lib/mails-offres";
import { estFormule } from "@/lib/premium-config";

/** Active / renouvelle (Essentiel ou Illimité, 30 jours) ou retire l'abonnement d'un étudiant. */
export async function POST(request: Request) {
  // Action sensible (donne un accès payant) : refuse les requêtes d'un autre site.
  if (!origineValide(request)) return NextResponse.json({ error: "Origine refusée" }, { status: 403 });
  if (!(await estAuthentifie())) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  let body: { etudiantId?: string; action?: string; formule?: string; note?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }
  const id = body.etudiantId ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Étudiant requis" }, { status: 400 });

  if (body.action === "accorder") {
    if (!estFormule(body.formule)) return NextResponse.json({ error: "Formule requise" }, { status: 400 });
    const formule = body.formule;
    const r = await accorderPremium(id, formule, (body.note ?? "").trim().slice(0, 300));
    if (!r) return NextResponse.json({ error: "Étudiant introuvable" }, { status: 404 });
    let mail = true;
    try {
      await envoyerActivationPremium(r.email, r.jusqua, formule);
    } catch (e) {
      mail = false;
      console.error("[admin premium] mail d'activation:", e instanceof Error ? e.message : e);
    }
    return NextResponse.json({ status: "ok", jusqua: r.jusqua, mail });
  }
  if (body.action === "retirer") {
    const ok = await retirerPremium(id);
    if (!ok) return NextResponse.json({ error: "Aucun abonnement actif" }, { status: 404 });
    await marquerFinSansEmail(id);
    return NextResponse.json({ status: "ok" });
  }
  return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
}
