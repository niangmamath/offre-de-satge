import { NextResponse } from "next/server";
import { estAuthentifie } from "@/lib/admin";
import { origineValide } from "@/lib/limites";
import { getOffreBySlug } from "@/lib/db";
import { annulerCommande, demarrerCommande, enregistrerCandidature, supprimerCandidature } from "@/lib/candidatures";
import { envoyerDemarrageCandidatures, envoyerFinCandidatures } from "@/lib/mails-offres";

const UUID = /^[0-9a-f-]{36}$/i;
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

async function mailSansBloquer(f: () => Promise<void>): Promise<boolean> {
  try {
    await f();
    return true;
  } catch (e) {
    console.error("[admin candidatures] mail:", e instanceof Error ? e.message : e);
    return false;
  }
}

/** Actions de l'admin sur les commandes « On postule pour vous ». */
export async function POST(request: Request) {
  if (!origineValide(request)) return NextResponse.json({ error: "Origine refusée" }, { status: 403 });
  if (!(await estAuthentifie())) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  let b: Record<string, unknown>;
  try {
    b = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }
  const commandeId = txt(b.commandeId, 60);
  if (!UUID.test(commandeId)) return NextResponse.json({ error: "Commande requise" }, { status: 400 });

  switch (b.action) {
    case "demarrer": {
      const r = await demarrerCommande(commandeId);
      if (!r) return NextResponse.json({ error: "Commande introuvable ou déjà démarrée" }, { status: 404 });
      const mail = await mailSansBloquer(() => envoyerDemarrageCandidatures(r.email));
      return NextResponse.json({ status: "ok", mail });
    }
    case "annuler": {
      const ok = await annulerCommande(commandeId);
      return ok
        ? NextResponse.json({ status: "ok" })
        : NextResponse.json({ error: "Seule une commande en attente de paiement peut être annulée" }, { status: 400 });
    }
    case "candidature": {
      // Offre du site (slug) ou offre externe (poste + entreprise + lien).
      const slug = txt(b.offreSlug, 200);
      let c = { offreSlug: null as string | null, poste: txt(b.poste, 200), entreprise: txt(b.entreprise, 200), lien: txt(b.lien, 500), note: txt(b.note, 300) };
      if (slug) {
        const o = await getOffreBySlug(slug);
        if (!o) return NextResponse.json({ error: "Offre introuvable" }, { status: 404 });
        c = { ...c, offreSlug: o.slug, poste: o.poste, entreprise: o.entite ?? "", lien: "" };
      }
      if (!c.poste) return NextResponse.json({ error: "Intitulé du poste requis" }, { status: 400 });
      if (c.lien && !/^https?:\/\//i.test(c.lien)) return NextResponse.json({ error: "Lien invalide" }, { status: 400 });
      const r = await enregistrerCandidature(commandeId, c);
      if ("refus" in r) return NextResponse.json({ error: r.refus }, { status: 400 });
      const terminee = r.terminee;
      const mail = terminee ? await mailSansBloquer(() => envoyerFinCandidatures(terminee.email)) : true;
      return NextResponse.json({ status: "ok", terminee: !!terminee, mail });
    }
    case "supprimer": {
      const id = txt(b.candidatureId, 60);
      if (!UUID.test(id)) return NextResponse.json({ error: "Candidature requise" }, { status: 400 });
      const ok = await supprimerCandidature(commandeId, id);
      return ok ? NextResponse.json({ status: "ok" }) : NextResponse.json({ error: "Suppression impossible" }, { status: 400 });
    }
    default:
      return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
  }
}
