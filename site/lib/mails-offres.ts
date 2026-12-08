import { getTransport, fromAddress } from "./mailer";
import { siteUrl } from "./site-url";
import { cadre } from "./mails-etudiants";
import {
  DUREE_JOURS,
  FORMULES,
  QUOTA_GRATUIT_SEMAINE,
  SERVICE_CANDIDATURES,
  SERVICE_NOM,
  SERVICE_PRIX_MAD,
  type Formule,
} from "./premium-config";

// Emails des offres payantes : activation, service de candidatures, relances.
// Lèvent une exception si l'envoi échoue (l'appelant décide).

const dateFr = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Casablanca" });

const bouton = (lien: string, texte: string) =>
  `<a href="${lien}" style="display:block;text-align:center;margin:20px 0;background:linear-gradient(135deg,#4338ca,#7c3aed);color:#fff;padding:12px;border-radius:999px;text-decoration:none;font-weight:600;font-size:14px;">${texte}</a>`;

const PIED_SERVICE = "Vous recevez cet email car vous avez un compte sur Stages au Maroc.";
const piedCommercial = (lienDesinscription: string) =>
  `Vous recevez cet email car vous avez un compte sur Stages au Maroc. <a href="${lienDesinscription}" style="color:#999;">Ne plus recevoir ces rappels</a>.`;

async function envoyer(to: string, subject: string, text: string, html: string, headers?: Record<string, string>) {
  const t = getTransport();
  if (!t) throw new Error("SMTP non configuré");
  await t.sendMail({ from: fromAddress(), to, subject, text, html, headers });
}

// --- Abonnements Premium -------------------------------------------------------

const ESS = FORMULES.essentiel;
const ILL = FORMULES.illimite;
const LIEN_OFFRES = `${siteUrl}/mon-espace/premium`;
/** Rappel des deux formules, en HTML. */
const FORMULES_HTML = `<ul>
  <li><strong>${ESS.nom}</strong> — ${ESS.prix} MAD : ${ESS.adaptations} adaptations de CV sur ${DUREE_JOURS} jours + lettres de motivation ;</li>
  <li><strong>${ILL.nom}</strong> — ${ILL.prix} MAD : adaptations illimitées pendant ${DUREE_JOURS} jours + lettres de motivation.</li>
</ul>
<p style="color:#666;font-size:13px;">Sans engagement : aucun renouvellement automatique.</p>`;
const FORMULES_TEXTE = `${ESS.nom} ${ESS.prix} MAD (${ESS.adaptations} adaptations / ${DUREE_JOURS} jours) ou ${ILL.nom} ${ILL.prix} MAD (illimité / ${DUREE_JOURS} jours)`;

export async function envoyerActivationPremium(email: string, jusqua: string, formule: Formule) {
  const lien = `${siteUrl}/mon-espace/adapter`;
  const nom = FORMULES[formule].nom;
  const contenu =
    formule === "essentiel"
      ? `vos adaptations de CV (${ESS.adaptations} par période de ${DUREE_JOURS} jours) et une lettre de motivation pour chaque offre`
      : "des adaptations de CV illimitées et une lettre de motivation pour chaque offre";
  await envoyer(
    email,
    `Votre offre ${nom} est activée — Stages au Maroc`,
    `Merci ! Votre offre ${nom} est active jusqu'au ${dateFr(jusqua)} : ${contenu}. ${lien}`,
    cadre(
      `Votre offre ${nom} est activée`,
      `<p>Merci ! Votre offre <strong>${nom}</strong> est active jusqu'au <strong>${dateFr(jusqua)}</strong>.</p>
       <p>Vous avez accès à ${contenu}. Le nombre d'adaptations restantes s'affiche dans votre espace.</p>
       ${bouton(lien, "Adapter mon CV")}
       <p style="color:#666;font-size:13px;">Votre offre ne se renouvelle pas automatiquement : nous vous préviendrons avant la fin.</p>`,
      PIED_SERVICE
    )
  );
}

export async function envoyerRappelExpiration(email: string, jusqua: string, jours: number) {
  const quand = jours <= 1 ? "demain" : `dans ${jours} jours`;
  await envoyer(
    email,
    `Votre offre Premium se termine ${quand}`,
    `Votre offre Premium se termine le ${dateFr(jusqua)}. Pour continuer : ${FORMULES_TEXTE}. ${LIEN_OFFRES}`,
    cadre(
      `Votre offre Premium se termine ${quand}`,
      `<p>Votre offre Premium prend fin le <strong>${dateFr(jusqua)}</strong>. Ensuite, vous repasserez à ${QUOTA_GRATUIT_SEMAINE} adaptations gratuites par semaine, sans lettre de motivation.</p>
       <p>Vous êtes en pleine recherche ? Renouvelez avant la fin : les jours restants (et, pour l'offre ${ESS.nom}, les adaptations restantes) sont conservés.</p>
       ${FORMULES_HTML}
       ${bouton(LIEN_OFFRES, "Renouveler mon offre")}`,
      PIED_SERVICE
    )
  );
}

export async function envoyerPremiumTermine(email: string) {
  await envoyer(
    email,
    "Votre offre Premium est terminée",
    `Votre offre Premium est arrivée à son terme. Vos CV et lettres restent disponibles. Pour la réactiver : ${FORMULES_TEXTE}. ${LIEN_OFFRES}`,
    cadre(
      "Votre offre Premium est terminée",
      `<p>Votre offre Premium est arrivée à son terme. Vos CV et vos lettres restent disponibles dans votre espace.</p>
       <p>Vous gardez ${QUOTA_GRATUIT_SEMAINE} adaptations gratuites par semaine. Pour aller plus loin, réactivez une offre quand vous voulez :</p>
       ${FORMULES_HTML}
       ${bouton(LIEN_OFFRES, "Voir les offres")}`,
      PIED_SERVICE
    )
  );
}

// --- Relances commerciales (désinscription possible) ------------------------------

export async function envoyerRelanceQuota(email: string, lienDesinscription: string) {
  await envoyer(
    email,
    "Vos adaptations gratuites de la semaine sont utilisées",
    `Vous avez utilisé vos ${QUOTA_GRATUIT_SEMAINE} adaptations gratuites de la semaine (elles reviennent lundi). Pour continuer dès maintenant, avec une lettre de motivation pour chaque offre : ${FORMULES_TEXTE}. ${LIEN_OFFRES}\n\nNe plus recevoir ces rappels : ${lienDesinscription}`,
    cadre(
      "Continuez à postuler dès aujourd'hui",
      `<p>Vous avez utilisé vos <strong>${QUOTA_GRATUIT_SEMAINE} adaptations gratuites</strong> de la semaine. Bravo pour ces candidatures !</p>
       <p>Elles reviennent lundi. Pour ne pas attendre, et obtenir une lettre de motivation pour chaque offre :</p>
       ${FORMULES_HTML}
       ${bouton(LIEN_OFFRES, "Comparer les offres")}`,
      piedCommercial(lienDesinscription)
    ),
    { "List-Unsubscribe": `<${lienDesinscription}>` }
  );
}

/** Abonné Essentiel qui a utilisé toutes ses adaptations avant la fin. */
export async function envoyerRelanceEssentielEpuise(email: string, jusqua: string, lienDesinscription: string) {
  await envoyer(
    email,
    `Vos ${ESS.adaptations} adaptations ${ESS.nom} sont utilisées`,
    `Vous avez utilisé les ${ESS.adaptations} adaptations de votre offre ${ESS.nom} (active jusqu'au ${dateFr(jusqua)}). Vous gardez ${QUOTA_GRATUIT_SEMAINE} adaptations gratuites par semaine. Pour continuer sans limite : ${ILL.nom} ${ILL.prix} MAD, illimité jusqu'à la fin de votre offre actuelle puis ${DUREE_JOURS} jours de plus. ${LIEN_OFFRES}\n\nNe plus recevoir ces rappels : ${lienDesinscription}`,
    cadre(
      "Vous postulez beaucoup : passez à l'Illimité",
      `<p>Vous avez utilisé les <strong>${ESS.adaptations} adaptations</strong> de votre offre ${ESS.nom}, active jusqu'au ${dateFr(jusqua)}. Vous gardez ${QUOTA_GRATUIT_SEMAINE} adaptations gratuites par semaine.</p>
       <p>Avec l'offre <strong>${ILL.nom}</strong> (${ILL.prix} MAD), vos adaptations deviennent illimitées <strong>dès maintenant</strong>, jusqu'à la fin de votre offre actuelle, puis pendant ${DUREE_JOURS} jours de plus.</p>
       ${bouton(LIEN_OFFRES, `Passer à l'offre ${ILL.nom}`)}`,
      piedCommercial(lienDesinscription)
    ),
    { "List-Unsubscribe": `<${lienDesinscription}>` }
  );
}

export async function envoyerRelancePromo(email: string, lienDesinscription: string) {
  const lienService = `${siteUrl}/mon-espace/candidatures`;
  await envoyer(
    email,
    "Multipliez vos candidatures ce mois-ci",
    `Nouvelles offres de stage chaque jour. Avec une offre Premium, un CV adapté et une lettre de motivation pour chaque offre : ${FORMULES_TEXTE}. ${LIEN_OFFRES}. Pas le temps ? « ${SERVICE_NOM} » : ${SERVICE_CANDIDATURES} candidatures envoyées pour vous (${SERVICE_PRIX_MAD} MAD) : ${lienService}\n\nNe plus recevoir ces rappels : ${lienDesinscription}`,
    cadre(
      "Multipliez vos candidatures",
      `<p>De nouvelles offres de stage arrivent chaque jour sur Stages au Maroc. Plus vous postulez avec un CV ciblé, plus vous avez de chances d'obtenir un entretien.</p>
       <p>Avec une offre Premium, un CV adapté <strong>et</strong> une lettre de motivation pour chaque offre :</p>
       ${FORMULES_HTML}
       ${bouton(LIEN_OFFRES, "Comparer les offres")}
       <p><strong>Pas le temps ?</strong> Avec « ${SERVICE_NOM} », nous envoyons ${SERVICE_CANDIDATURES} candidatures pour vous sur les domaines de votre choix (${SERVICE_PRIX_MAD} MAD).</p>
       <p style="text-align:center;"><a href="${lienService}" style="color:#4338ca;font-weight:600;">En savoir plus</a></p>`,
      piedCommercial(lienDesinscription)
    ),
    { "List-Unsubscribe": `<${lienDesinscription}>` }
  );
}

// --- Service « On postule pour vous » ---------------------------------------------

export async function envoyerDemarrageCandidatures(email: string) {
  const lien = `${siteUrl}/mon-espace/candidatures`;
  await envoyer(
    email,
    "Votre commande « On postule pour vous » démarre",
    `Paiement reçu, merci ! Nous commençons à envoyer vos ${SERVICE_CANDIDATURES} candidatures. Suivez-les ici : ${lien}`,
    cadre(
      "C'est parti pour vos candidatures",
      `<p>Paiement reçu, merci ! Nous commençons à envoyer vos <strong>${SERVICE_CANDIDATURES} candidatures</strong> sur les offres qui correspondent à votre profil.</p>
       <p>Chaque candidature envoyée apparaît dans votre espace, avec l'offre et l'entreprise. Surveillez votre boîte mail et votre téléphone : les recruteurs vous contacteront directement.</p>
       ${bouton(lien, "Suivre mes candidatures")}`,
      PIED_SERVICE
    )
  );
}

export async function envoyerFinCandidatures(email: string) {
  const lien = `${siteUrl}/mon-espace/candidatures`;
  await envoyer(
    email,
    `Vos ${SERVICE_CANDIDATURES} candidatures ont été envoyées`,
    `Vos ${SERVICE_CANDIDATURES} candidatures ont été envoyées. Le détail est dans votre espace : ${lien}`,
    cadre(
      `Vos ${SERVICE_CANDIDATURES} candidatures sont envoyées`,
      `<p>Toutes vos candidatures ont été envoyées. Retrouvez la liste des offres et des entreprises dans votre espace.</p>
       <p>Conseil : préparez-vous aux entretiens en relisant chaque offre, et répondez vite aux recruteurs qui vous contactent.</p>
       ${bouton(lien, "Voir mes candidatures")}`,
      PIED_SERVICE
    )
  );
}
