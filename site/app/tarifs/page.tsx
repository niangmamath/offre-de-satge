import type { Metadata } from "next";
import Link from "next/link";
import { CapIcon, CheckIcon, SparkleIcon } from "@/components/icons";
import GrilleFormules from "@/components/GrilleFormules";
import {
  DUREE_JOURS,
  FORMULES,
  LIMITE_CV_PAR_JOUR,
  LIMITE_LETTRES_PAR_JOUR,
  QUOTA_GRATUIT_SEMAINE,
  SERVICE_CANDIDATURES,
  SERVICE_NOM,
  SERVICE_PRIX_MAD,
  prixParAdaptation,
} from "@/lib/premium-config";

// Page publique des offres, liée depuis l'accueil. Principes : un choix
// guidé (quelle offre pour quel besoin), le prix ramené à l'unité, une offre
// recommandée, des objections levées dans la FAQ, mais aucune fausse
// urgence, aucun faux avis, aucun chiffre inventé : tout ce qui est écrit
// ici est vrai et vérifiable (limites comprises).

const ESS = FORMULES.essentiel;
const ILL = FORMULES.illimite;

const TITRE = "Nos offres : CV adapté et lettre de motivation pour vos stages";
const DESCRIPTION = `Gratuit : ${QUOTA_GRATUIT_SEMAINE} CV adaptés par semaine. ${ESS.nom} : ${ESS.adaptations} CV + lettres pour ${ESS.prix} MAD. ${ILL.nom} : ${ILL.prix} MAD. Sans engagement, sans renouvellement automatique.`;

export const metadata: Metadata = {
  title: TITRE,
  description: DESCRIPTION,
  alternates: { canonical: "/tarifs" },
  openGraph: { title: TITRE, description: DESCRIPTION, type: "website" },
  twitter: { card: "summary", title: TITRE, description: DESCRIPTION },
};

const COMPARATIF: { ligne: string; gratuit: string; essentiel: string; illimite: string }[] = [
  { ligne: "Prix", gratuit: "0 MAD", essentiel: `${ESS.prix} MAD`, illimite: `${ILL.prix} MAD` },
  { ligne: "Durée", gratuit: "Sans limite", essentiel: `${DUREE_JOURS} jours`, illimite: `${DUREE_JOURS} jours` },
  {
    ligne: "Adaptations de CV",
    gratuit: `${QUOTA_GRATUIT_SEMAINE} par semaine`,
    essentiel: `${ESS.adaptations} sur ${DUREE_JOURS} jours`,
    illimite: `Illimitées (${LIMITE_CV_PAR_JOUR} max. par jour)`,
  },
  { ligne: "Prix par CV adapté", gratuit: "0 MAD", essentiel: `${prixParAdaptation()} MAD`, illimite: `${(ILL.prix / 60).toFixed(2).replace(".", ",")} MAD à 60 CV, moins au-delà` },
  { ligne: "Lettre de motivation par offre", gratuit: "—", essentiel: "Oui", illimite: "Oui" },
  { ligne: "Analyse de l'offre et export PDF", gratuit: "Oui", essentiel: "Oui", illimite: "Oui" },
  { ligne: "Renouvellement automatique", gratuit: "—", essentiel: "Jamais", illimite: "Jamais" },
];

const CHOISIR = [
  {
    si: "Vous ciblez quelques offres précises",
    alors: `Restez sur l'offre Gratuit : ${QUOTA_GRATUIT_SEMAINE} CV adaptés chaque semaine, c'est souvent suffisant.`,
  },
  {
    si: "Vous postulez régulièrement, environ une offre par jour",
    alors: `Prenez ${ESS.nom} : ${ESS.adaptations} CV et autant de lettres pour ${ESS.prix} MAD, soit ${prixParAdaptation()} MAD par candidature.`,
  },
  {
    si: "Vous êtes en pleine saison PFE et postulez partout",
    alors: `Prenez ${ILL.nom} : au-delà de ${ESS.adaptations} candidatures dans le mois, vous postulez sans compter, pour un prix fixe de ${ILL.prix} MAD.`,
  },
];

const FAQ = [
  {
    q: "Comment se passe le paiement ?",
    r: `Vous cliquez sur l'offre choisie : WhatsApp s'ouvre avec un message déjà rédigé (offre et email de votre compte). Nous vous indiquons comment régler (virement, Cash Plus, Wafacash…). Aucune carte bancaire n'est demandée sur le site.`,
  },
  {
    q: "Combien de temps pour l'activation ?",
    r: "L'activation est faite à la main, dès que nous voyons votre paiement : ce n'est donc pas instantané, surtout la nuit. Vous recevez un email de confirmation au moment de l'activation, et les 30 jours commencent à ce moment-là.",
  },
  {
    q: "Mon abonnement se renouvelle-t-il tout seul ?",
    r: "Non, jamais. Vous ne payez que ce que vous décidez de payer. Nous vous envoyons un email quelques jours avant la fin ; si vous ne faites rien, vous repassez simplement à l'offre Gratuit, et vos CV et lettres restent disponibles.",
  },
  {
    q: `Que se passe-t-il si j'utilise mes ${ESS.adaptations} adaptations avant la fin ?`,
    r: `Vous gardez au minimum vos ${QUOTA_GRATUIT_SEMAINE} adaptations gratuites par semaine et vos lettres de motivation jusqu'à la fin de l'offre. Vous pouvez aussi passer à l'offre ${ILL.nom} : elle prend effet tout de suite, et vos jours restants sont conservés.`,
  },
  {
    q: "Si je renouvelle avant la fin, est-ce que je perds quelque chose ?",
    r: `Non. Les ${DUREE_JOURS} nouveaux jours s'ajoutent à ceux qui restent, et pour l'offre ${ESS.nom}, les adaptations non utilisées s'ajoutent aux ${ESS.adaptations} nouvelles.`,
  },
  {
    q: "Pourquoi une limite par jour dans l'offre Illimité ?",
    r: `Pour éviter le partage de compte et les usages automatisés. ${LIMITE_CV_PAR_JOUR} CV et ${LIMITE_LETTRES_PAR_JOUR} lettres par jour, c'est bien plus qu'une recherche de stage intensive : un étudiant ne l'atteint pas en pratique.`,
  },
  {
    q: "Est-ce que ça garantit un stage ?",
    r: "Non, et personne ne peut le garantir honnêtement. L'outil vous fait gagner du temps et rend chaque candidature plus pertinente pour l'offre visée. La décision reste celle du recruteur.",
  },
  {
    q: "L'IA peut-elle inventer des expériences ?",
    r: "Non. Elle reformule et réorganise uniquement ce qui figure dans votre CV. Les lettres de motivation sont relues automatiquement pour retirer toute affirmation absente de votre parcours, et ce qui reste à vérifier vous est signalé avant l'envoi.",
  },
];

function FaqJsonLd() {
  const json = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.r } })),
  };
  // eslint-disable-next-line react/no-danger
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(json) }} />;
}

export default function Page() {
  return (
    <div className="flex min-h-full flex-col bg-gray-50">
      <FaqJsonLd />
      <header className="bg-gradient-to-br from-indigo-700 via-violet-700 to-fuchsia-700 px-4 pb-24 pt-10 sm:px-6 sm:pt-14">
        <div className="mx-auto max-w-5xl">
          <Link href="/" className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-white">
            <CapIcon className="h-5 w-5 shrink-0" />
            Stages au Maroc
          </Link>
          <h1 className="mt-6 max-w-3xl text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Un CV et une lettre adaptés à chaque offre de stage
          </h1>
          <p className="mt-3 max-w-2xl text-base text-indigo-100">
            Les recruteurs, et leurs logiciels de tri, cherchent dans votre candidature les mots de leur annonce. Un CV
            ciblé passe en haut de la pile. Commencez gratuitement, payez seulement si vous avez besoin de plus.
          </p>
          <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-white">
            {["Sans carte bancaire", "Sans engagement", "Aucun renouvellement automatique"].map((t) => (
              <li key={t} className="flex items-center gap-1.5">
                <CheckIcon className="h-4 w-4 shrink-0" />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </header>

      <main className="mx-auto -mt-16 w-full max-w-5xl flex-1 px-4 pb-12 sm:px-6">
        <GrilleFormules />

        <section className="mt-12">
          <h2 className="text-xl font-bold text-gray-900">Quelle offre pour vous ?</h2>
          <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            {CHOISIR.map((c) => (
              <li key={c.si} className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                <p className="font-semibold text-gray-900">{c.si}</p>
                <p className="mt-1 text-sm leading-relaxed text-gray-600">{c.alors}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-12">
          <h2 className="text-xl font-bold text-gray-900">Tout comparer, limites comprises</h2>
          <div className="mt-4 overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3 font-semibold" />
                  <th className="px-4 py-3 font-semibold">Gratuit</th>
                  <th className="px-4 py-3 font-semibold text-indigo-700">{ESS.nom}</th>
                  <th className="px-4 py-3 font-semibold">{ILL.nom}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {COMPARATIF.map((l) => (
                  <tr key={l.ligne}>
                    <th scope="row" className="px-4 py-3 font-medium text-gray-900">
                      {l.ligne}
                    </th>
                    <td className="px-4 py-3 text-gray-700">{l.gratuit}</td>
                    <td className="bg-indigo-50/50 px-4 py-3 font-medium text-gray-900">{l.essentiel}</td>
                    <td className="px-4 py-3 text-gray-700">{l.illimite}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-5 sm:p-6">
            <h2 className="text-lg font-bold text-gray-900">Ce que vous obtenez pour chaque offre</h2>
            <ul className="mt-3 space-y-2 text-sm text-gray-700">
              {[
                "Un CV réorganisé : ce qui correspond à l'offre passe en premier",
                "Une analyse : vos points forts et les compétences demandées qui vous manquent",
                "Une lettre de motivation rédigée pour l'entreprise et le poste (offres payantes)",
                "Tout est modifiable avant de télécharger le PDF",
              ].map((t) => (
                <li key={t} className="flex gap-2">
                  <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
            <h2 className="text-lg font-bold text-gray-900">Nos engagements</h2>
            <ul className="mt-3 space-y-2 text-sm text-gray-700">
              {[
                "Aucune expérience, date ou compétence inventée dans vos documents",
                "Aucun prélèvement : vous payez chaque période, si vous le décidez",
                "Vos CV ne sont visibles que par vous et ne servent pas à entraîner une IA",
                "Vous pouvez supprimer vos CV ou votre compte à tout moment",
              ].map((t) => (
                <li key={t} className="flex gap-2">
                  <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mt-12 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Service</p>
              <h2 className="mt-1 text-lg font-bold text-gray-900">Pas le temps de postuler ? « {SERVICE_NOM} »</h2>
              <p className="mt-1 text-sm leading-relaxed text-gray-700">
                Vous choisissez vos domaines et vos villes, nous envoyons <strong>{SERVICE_CANDIDATURES} candidatures</strong>{" "}
                en votre nom avec votre CV, et vous suivez chaque envoi (poste, entreprise, date) depuis votre espace.
                Nous ne vous demandons jamais vos mots de passe.
              </p>
            </div>
            <div className="text-right">
              <p className="text-2xl font-extrabold text-gray-900">{SERVICE_PRIX_MAD} MAD</p>
              <p className="text-xs text-gray-500">pour {SERVICE_CANDIDATURES} candidatures</p>
              <Link
                href="/mon-espace/candidatures"
                rel="nofollow"
                prefetch={false}
                className="mt-2 inline-block text-sm font-semibold text-indigo-600 hover:underline"
              >
                Commander →
              </Link>
            </div>
          </div>
        </section>

        <section className="mt-12">
          <h2 className="text-xl font-bold text-gray-900">Questions fréquentes</h2>
          <div className="mt-4 space-y-3">
            {FAQ.map((f) => (
              <details key={f.q} className="group rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                <summary className="cursor-pointer list-none font-semibold text-gray-900 marker:hidden">
                  <span className="mr-2 inline-block text-indigo-600 transition group-open:rotate-90">›</span>
                  {f.q}
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-gray-600">{f.r}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mt-12 rounded-2xl bg-gradient-to-br from-indigo-700 via-violet-700 to-fuchsia-700 p-6 text-center sm:p-8">
          <h2 className="text-xl font-bold text-white sm:text-2xl">Essayez d&apos;abord, gratuitement</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-indigo-100">
            Créez votre compte, déposez votre CV et adaptez-le à {QUOTA_GRATUIT_SEMAINE} offres cette semaine. Vous
            jugerez sur pièce avant de payer quoi que ce soit.
          </p>
          <Link
            href={`/inscription?suivant=${encodeURIComponent("/mon-espace/nouveau-cv")}`}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-indigo-700 shadow-md transition hover:bg-indigo-50"
          >
            <SparkleIcon className="h-4 w-4" />
            Créer mon compte gratuit
          </Link>
        </section>

        <p className="mt-8 text-center text-xs text-gray-500">
          Prix en dirhams marocains. Questions ?{" "}
          <Link href="/contact" className="text-indigo-600 hover:underline">
            Contactez-nous
          </Link>
          {" · "}
          <Link href="/politique-confidentialite" className="hover:underline">
            Confidentialité
          </Link>
        </p>
      </main>
    </div>
  );
}
