import { getTransport, fromAddress } from "./mailer";
import { siteUrl } from "./site-url";
import { cadre } from "./mails-etudiants";
import {
  NOM_PACK,
  PACK_DUREE_JOURS,
  PACK_PRIX_MAD,
  QUOTA_GRATUIT_MOIS,
  SERVICE_CANDIDATURES,
  SERVICE_NOM,
  SERVICE_PRIX_MAD,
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

// --- Pack Premium --------------------------------------------------------------

export async function envoyerActivationPremium(email: string, jusqua: string) {
  const lien = `${siteUrl}/mon-espace/adapter`;
  await envoyer(
    email,
    `Votre ${NOM_PACK} est activé — Stages au Maroc`,
    `Merci ! Votre ${NOM_PACK} est actif jusqu'au ${dateFr(jusqua)} : adaptations illimitées et lettres de motivation. ${lien}`,
    cadre(
      `Votre ${NOM_PACK} est activé`,
      `<p>Merci ! Votre ${NOM_PACK} est actif jusqu'au <strong>${dateFr(jusqua)}</strong>.</p>
       <p>Adaptez votre CV à autant d'offres que vous voulez et générez une lettre de motivation pour chacune.</p>
       ${bouton(lien, "Adapter mon CV")}
       <p style="color:#666;font-size:13px;">Le Pack ne se renouvelle pas automatiquement : nous vous préviendrons avant la fin.</p>`,
      PIED_SERVICE
    )
  );
}

export async function envoyerRappelExpiration(email: string, jusqua: string, jours: number) {
  const lien = `${siteUrl}/mon-espace/premium`;
  const quand = jours <= 1 ? "demain" : `dans ${jours} jours`;
  await envoyer(
    email,
    `Votre ${NOM_PACK} se termine ${quand}`,
    `Votre ${NOM_PACK} se termine le ${dateFr(jusqua)}. Pour continuer sans limite (${PACK_PRIX_MAD} MAD / ${PACK_DUREE_JOURS} jours) : ${lien}`,
    cadre(
      `Votre ${NOM_PACK} se termine ${quand}`,
      `<p>Votre ${NOM_PACK} prend fin le <strong>${dateFr(jusqua)}</strong>. Ensuite, vous repasserez à ${QUOTA_GRATUIT_MOIS} adaptations gratuites par mois, sans lettre de motivation.</p>
       <p>Vous êtes en pleine recherche ? Prolongez de ${PACK_DUREE_JOURS} jours pour ${PACK_PRIX_MAD} MAD : les jours restants sont conservés.</p>
       ${bouton(lien, "Prolonger mon Pack")}`,
      PIED_SERVICE
    )
  );
}

export async function envoyerPremiumTermine(email: string) {
  const lien = `${siteUrl}/mon-espace/premium`;
  await envoyer(
    email,
    `Votre ${NOM_PACK} est terminé`,
    `Votre ${NOM_PACK} est arrivé à son terme. Vos CV et lettres restent disponibles. Pour le réactiver : ${lien}`,
    cadre(
      `Votre ${NOM_PACK} est terminé`,
      `<p>Votre ${NOM_PACK} est arrivé à son terme. Vos CV et vos lettres restent disponibles dans votre espace.</p>
       <p>Il vous reste ${QUOTA_GRATUIT_MOIS} adaptations gratuites par mois. Pour continuer sans limite, réactivez-le quand vous voulez.</p>
       ${bouton(lien, "Réactiver mon Pack")}`,
      PIED_SERVICE
    )
  );
}

// --- Relances commerciales (désinscription possible) ------------------------------

export async function envoyerRelanceQuota(email: string, lienDesinscription: string) {
  const lien = `${siteUrl}/mon-espace/premium`;
  await envoyer(
    email,
    "Vos adaptations gratuites du mois sont utilisées",
    `Vous avez utilisé vos ${QUOTA_GRATUIT_MOIS} adaptations gratuites ce mois-ci. Avec le ${NOM_PACK} (${PACK_PRIX_MAD} MAD / ${PACK_DUREE_JOURS} jours) : adaptations illimitées et lettre de motivation pour chaque offre. ${lien}\n\nNe plus recevoir ces rappels : ${lienDesinscription}`,
    cadre(
      "Continuez à postuler sans limite",
      `<p>Vous avez utilisé vos <strong>${QUOTA_GRATUIT_MOIS} adaptations gratuites</strong> de ce mois-ci. Bravo pour ces candidatures !</p>
       <p>Avec le <strong>${NOM_PACK}</strong> (${PACK_PRIX_MAD} MAD pour ${PACK_DUREE_JOURS} jours, sans engagement) :</p>
       <ul><li>adaptations de CV illimitées ;</li><li>une lettre de motivation rédigée pour chaque offre.</li></ul>
       ${bouton(lien, `Découvrir le ${NOM_PACK}`)}`,
      piedCommercial(lienDesinscription)
    ),
    { "List-Unsubscribe": `<${lienDesinscription}>` }
  );
}

export async function envoyerRelancePromo(email: string, lienDesinscription: string) {
  const lienPremium = `${siteUrl}/mon-espace/premium`;
  const lienService = `${siteUrl}/mon-espace/candidatures`;
  await envoyer(
    email,
    "Multipliez vos candidatures ce mois-ci",
    `Nouvelles offres de stage chaque jour. ${NOM_PACK} : adaptations illimitées + lettres de motivation (${PACK_PRIX_MAD} MAD / ${PACK_DUREE_JOURS} jours) : ${lienPremium}. Pas le temps ? « ${SERVICE_NOM} » : ${SERVICE_CANDIDATURES} candidatures envoyées pour vous (${SERVICE_PRIX_MAD} MAD) : ${lienService}\n\nNe plus recevoir ces rappels : ${lienDesinscription}`,
    cadre(
      "Multipliez vos candidatures",
      `<p>De nouvelles offres de stage arrivent chaque jour sur Stages au Maroc. Plus vous postulez avec un CV ciblé, plus vous décrochez d'entretiens.</p>
       <p><strong>${NOM_PACK}</strong> — ${PACK_PRIX_MAD} MAD pour ${PACK_DUREE_JOURS} jours : adaptations illimitées et une lettre de motivation pour chaque offre.</p>
       ${bouton(lienPremium, `Découvrir le ${NOM_PACK}`)}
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
