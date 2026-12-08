import { NextResponse } from "next/server";
import { etudiantCourant } from "@/lib/etudiants";
import { commandeDeEtudiant, referenceCommande } from "@/lib/candidatures";
import {
  NOM_PACK,
  PACK_DUREE_JOURS,
  PACK_PRIX_MAD,
  SERVICE_CANDIDATURES,
  SERVICE_NOM,
  SERVICE_PRIX_MAD,
} from "@/lib/premium-config";
import { siteUrl } from "@/lib/site-url";

// Ouvre WhatsApp avec un message pré-rempli. Le numéro (variable
// WHATSAPP_NUMERO, jamais dans le code : le dépôt est public) n'apparaît dans
// aucune page : seuls les étudiants connectés sont redirigés vers wa.me.
//   GET /api/whatsapp?sujet=premium
//   GET /api/whatsapp?sujet=candidatures&commande=<id>

export async function GET(request: Request) {
  const e = await etudiantCourant();
  if (!e) return NextResponse.redirect(`${siteUrl}/connexion?suivant=/mon-espace/premium`, 303);
  const numero = (process.env.WHATSAPP_NUMERO ?? "").replace(/\D/g, "");
  const sp = new URL(request.url).searchParams;
  const sujet = sp.get("sujet") === "candidatures" ? "candidatures" : "premium";
  const retour = sujet === "candidatures" ? "/mon-espace/candidatures" : "/mon-espace/premium";
  if (numero.length < 9) return NextResponse.redirect(`${siteUrl}${retour}?whatsapp=indisponible`, 303);

  let texte: string;
  if (sujet === "candidatures") {
    const id = sp.get("commande") ?? "";
    const c = /^[0-9a-f-]{36}$/i.test(id) ? await commandeDeEtudiant(e.id, id) : null;
    if (!c) return NextResponse.redirect(`${siteUrl}${retour}`, 303);
    texte =
      `Bonjour, je souhaite commander « ${SERVICE_NOM} » : ${SERVICE_CANDIDATURES} candidatures pour ${SERVICE_PRIX_MAD} MAD.\n` +
      `Référence : ${referenceCommande(c.id)}\nDomaines : ${c.domaines.join(", ") || "tous"}\nCompte : ${e.email}`;
  } else {
    texte = `Bonjour, je souhaite souscrire au ${NOM_PACK} (${PACK_PRIX_MAD} MAD / ${PACK_DUREE_JOURS} jours).\nCompte : ${e.email}`;
  }
  return NextResponse.redirect(`https://wa.me/${numero}?text=${encodeURIComponent(texte)}`, 303);
}
