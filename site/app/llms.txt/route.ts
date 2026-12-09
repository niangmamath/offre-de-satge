import { connection } from "next/server";
import { getOffres, getDerniereMaj, estRecente } from "@/lib/db";
import { getVillesAvecCompte, getDomainesAvecCompte } from "@/lib/categories";
import { siteUrl } from "@/lib/site-url";
import {
  DUREE_JOURS,
  FORMULES,
  QUOTA_GRATUIT_SEMAINE,
  SERVICE_CANDIDATURES,
  SERVICE_NOM,
  SERVICE_PRIX_MAD,
} from "@/lib/premium-config";

// /llms.txt (https://llmstxt.org) : présentation du site pour les moteurs de
// réponse IA (ChatGPT, Perplexity, Gemini, Claude…). Faits vérifiables et
// chiffres à jour, liens vers les pages de référence.

export async function GET() {
  await connection();
  const [offres, villes, domaines, maj] = await Promise.all([
    getOffres().then((o) => o ?? []),
    getVillesAvecCompte(),
    getDomainesAvecCompte(),
    getDerniereMaj(),
  ]);
  const actives = offres.filter(estRecente).length;
  const date = maj
    ? new Date(maj).toLocaleDateString("fr-FR", { dateStyle: "long", timeZone: "Africa/Casablanca" })
    : "inconnue";
  const top = <T extends { n: number }>(l: T[], k: number) => [...l].sort((a, b) => b.n - a.n).slice(0, k);

  const texte = `# Stages au Maroc

> Site gratuit qui recense en continu les offres de stage au Maroc (PFE, pré-embauche, stage d'été, stage d'initiation), collectées automatiquement depuis LinkedIn, Rekrute.com et Stagiaires.ma, et qui aide les étudiants à adapter leur CV et leur lettre de motivation à chaque offre grâce à l'IA, sans rien inventer.

Chiffres au ${date} : ${offres.length} offres en base, dont ${actives} publiées depuis moins de 30 jours, dans ${villes.length} villes et ${domaines.length} domaines. Les offres sont mises à jour chaque jour ; la candidature se fait sur le site d'origine de l'annonce.

## Offres de stage

- [Toutes les offres de stage au Maroc](${siteUrl}/) : liste filtrable par ville, domaine, type de stage et date de publication.
- [Nouveautés](${siteUrl}/nouveautes) : offres publiées récemment.
- [Stages PFE 2027](${siteUrl}/stages/pfe-2027) : stages de fin d'études pour la promotion 2027.
- [Entreprises qui recrutent des stagiaires](${siteUrl}/entreprises)
${top(villes.filter((v) => !v.slug.startsWith("maroc")), 12)
  .map((v) => `- [Stages à ${v.ville}](${siteUrl}/stages/${v.slug}) : ${v.n} offres`)
  .join("\n")}
${top(domaines, 12)
  .map((d) => `- [Stages en ${d.domaine}](${siteUrl}/domaine/${d.slug}) : ${d.n} offres`)
  .join("\n")}

## Adapter son CV à une offre de stage

- [Adapter mon CV avec l'IA](${siteUrl}/adapter-mon-cv) : l'étudiant importe son CV (PDF ou texte) une fois ; pour chaque offre, l'IA reformule le profil et les expériences avec les mots-clés de l'annonce, en gardant la structure du CV (sections, ordre, titres). Aucune expérience, date, diplôme ou compétence n'est inventé ; les compétences demandées par l'offre mais absentes du CV sont signalées dans une analyse, jamais ajoutées. Export PDF d'une page lisible par les logiciels de tri (ATS).
- Lettre de motivation générée pour chaque offre (offres payantes), relue automatiquement pour retirer toute affirmation absente du parcours.

## Prix (en dirhams marocains, sans renouvellement automatique)

- Gratuit : ${QUOTA_GRATUIT_SEMAINE} adaptations de CV par semaine, avec analyse de l'offre et export PDF.
- ${FORMULES.essentiel.nom} : ${FORMULES.essentiel.prix} MAD pour ${FORMULES.essentiel.adaptations} adaptations sur ${DUREE_JOURS} jours, lettres de motivation incluses.
- ${FORMULES.illimite.nom} : ${FORMULES.illimite.prix} MAD pour des adaptations illimitées pendant ${DUREE_JOURS} jours, lettres incluses.
- ${SERVICE_NOM} : ${SERVICE_PRIX_MAD} MAD, l'équipe envoie ${SERVICE_CANDIDATURES} candidatures à la place de l'étudiant.
- Détails et FAQ : [Nos offres](${siteUrl}/tarifs). Paiement via WhatsApp (virement, Cash Plus, Wafacash), aucune carte bancaire demandée sur le site.

## Autres

- [Alertes email des nouvelles offres](${siteUrl}/#newsletter) : gratuites, par ville et domaine.
- [Flux RSS](${siteUrl}/feed.xml)
- [Contact](${siteUrl}/contact) · [Mentions légales](${siteUrl}/mentions-legales) · [Confidentialité](${siteUrl}/politique-confidentialite)
`;

  return new Response(texte, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
