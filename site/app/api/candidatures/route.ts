import { NextResponse } from "next/server";
import { chaine, erreur, garde, lireJson } from "@/lib/api";
import { etudiantCourant } from "@/lib/etudiants";
import { limiteAtteinte } from "@/lib/limites";
import { creerCommande } from "@/lib/candidatures";
import { DOMAINES_NEWSLETTER } from "@/lib/newsletter-domaines";

/** Commande du service « On postule pour vous » (le paiement suit sur WhatsApp). */
export async function POST(request: Request) {
  const refus = garde(request);
  if (refus) return refus;
  const e = await etudiantCourant();
  if (!e) return erreur("Non connecté.", 401);
  const b = await lireJson(request);
  if (!b) return erreur("Requête invalide.");
  if (b.autorisation !== true) return erreur("Cochez l'autorisation pour que nous puissions postuler en votre nom.");
  const domaines = Array.isArray(b.domaines)
    ? [...new Set(b.domaines.filter((d): d is string => typeof d === "string" && DOMAINES_NEWSLETTER.includes(d)))]
    : [];
  if (!domaines.length) return erreur("Choisissez au moins un domaine.");
  const telephone = chaine(b.telephone, 30);
  if (telephone.replace(/\D/g, "").length < 9) return erreur("Indiquez un numéro de téléphone valide.");
  const baseId = chaine(b.baseId, 60);
  if (!/^[0-9a-f-]{36}$/i.test(baseId)) return erreur("Choisissez un CV.");
  if (await limiteAtteinte(`commande:${e.id}`, 10, 86_400)) return erreur("Trop de commandes aujourd'hui.", 429);

  const r = await creerCommande(e.id, {
    baseId,
    domaines,
    villes: chaine(b.villes, 200),
    telephone,
    notes: chaine(b.notes, 1000),
  });
  if ("refus" in r) return erreur(r.refus);
  return NextResponse.json({ id: r.id });
}
