import type { Metadata } from "next";
import Link from "next/link";
import { CapIcon, CheckIcon, SparkleIcon } from "@/components/icons";
import JsonLd from "@/components/JsonLd";
import { siteUrl } from "@/lib/site-url";
import { FORMULES, QUOTA_GRATUIT_SEMAINE } from "@/lib/premium-config";

// Page publique et indexable de la fonctionnalité « Adapter mon CV ». Les
// pages de l'espace étudiant (/mon-espace, /connexion, /inscription) sont
// privées ou en noindex : celle-ci est la seule que Google peut référencer.

const TITRE = "Adapter son CV à une offre de stage avec l'IA";
const DESCRIPTION =
  "Outil pour adapter votre CV à chaque offre de stage au Maroc (PFE, stage d'été, pré-embauche) : l'IA reformule votre CV avec les mots-clés de l'offre, en gardant votre structure et sans rien inventer. Export PDF.";

export const metadata: Metadata = {
  title: TITRE,
  description: DESCRIPTION,
  alternates: { canonical: "/adapter-mon-cv" },
  openGraph: { title: TITRE, description: DESCRIPTION, type: "website" },
  twitter: { card: "summary", title: TITRE, description: DESCRIPTION },
};

const ETAPES = [
  {
    titre: "Déposez votre CV une seule fois",
    texte: "Importez votre CV en PDF ou collez son texte. Il est converti en CV modifiable, que vous pouvez corriger.",
  },
  {
    titre: "Choisissez une offre",
    texte:
      "Une offre de Stages au Maroc en un clic, ou n'importe quelle autre annonce (LinkedIn, site d'entreprise...) dont vous collez la description.",
  },
  {
    titre: "Récupérez un CV ciblé",
    texte:
      "Profil et expériences reformulés avec le vocabulaire de l'offre, compétences pertinentes en premier, vos sections gardées telles quelles. Plus une analyse : points forts, compétences manquantes, conseils.",
  },
  {
    titre: "Modifiez et téléchargez",
    texte: "Retouchez chaque section, puis téléchargez un PDF propre, lisible par les logiciels de tri des recruteurs.",
  },
];

const FAQ = [
  {
    q: "Pourquoi adapter son CV à chaque offre de stage ?",
    r: "Les recruteurs, et les logiciels de tri qu'ils utilisent, cherchent dans votre CV les compétences et les mots-clés de l'annonce. Un CV générique les noie ou les place trop bas ; un CV adapté met en premier ce qui correspond à l'offre et augmente vos chances d'être contacté.",
  },
  {
    q: "L'IA peut-elle inventer des expériences ou des compétences ?",
    r: "Non. L'outil ne fait que reformuler ce qui figure déjà dans votre CV, en gardant vos sections et leur ordre : les entreprises, dates, diplômes et compétences sont repris tels quels. Si l'offre demande une compétence que vous n'avez pas, elle apparaît dans l'analyse comme « compétence manquante », jamais dans le CV.",
  },
  {
    q: "Est-ce gratuit ?",
    r: "Oui pour commencer : 3 adaptations de CV gratuites chaque semaine, avec l'analyse et l'export PDF. Pour postuler davantage, avec une lettre de motivation rédigée pour chaque offre : l'offre Essentiel (99 MAD, 30 adaptations sur 30 jours) ou l'offre Illimité (200 MAD, 30 jours). Aucun renouvellement automatique. Pas le temps ? Avec « On postule pour vous », nous envoyons 10 candidatures à votre place pour 100 MAD. Tous les détails sont sur la page Nos offres.",
  },
  {
    q: "Puis-je l'utiliser pour une offre publiée ailleurs ?",
    r: "Oui. Collez simplement le titre, l'entreprise et la description de l'annonce, qu'elle vienne de LinkedIn, de Rekrute ou du site d'une entreprise.",
  },
  {
    q: "Que deviennent mon CV et mes données ?",
    r: "Vos CV ne sont visibles que par vous. Vous pouvez supprimer un CV ou tout votre compte à tout moment, et ils ne servent pas à entraîner un modèle d'IA. Les détails sont dans la politique de confidentialité.",
  },
  {
    q: "Pour quels stages l'outil fonctionne-t-il ?",
    r: "Pour tous : stage PFE, stage d'été, stage d'observation, stage pré-embauche, dans tous les domaines (informatique, finance, ingénierie, marketing...).",
  },
];

export default function Page() {
  return (
    <div className="flex min-h-full flex-col bg-gray-50">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebApplication",
              name: "Adapter mon CV — Stages au Maroc",
              url: `${siteUrl}/adapter-mon-cv`,
              applicationCategory: "BusinessApplication",
              operatingSystem: "Web",
              inLanguage: "fr",
              description: DESCRIPTION,
              publisher: { "@id": `${siteUrl}/#organisation` },
              offers: [
                { "@type": "Offer", name: "Gratuit", price: "0", priceCurrency: "MAD", description: `${QUOTA_GRATUIT_SEMAINE} adaptations de CV par semaine` },
                { "@type": "Offer", name: FORMULES.essentiel.nom, price: String(FORMULES.essentiel.prix), priceCurrency: "MAD", description: `${FORMULES.essentiel.adaptations} adaptations sur 30 jours, lettres de motivation incluses` },
                { "@type": "Offer", name: FORMULES.illimite.nom, price: String(FORMULES.illimite.prix), priceCurrency: "MAD", description: "Adaptations illimitées pendant 30 jours, lettres de motivation incluses" },
              ],
            },
            {
              "@type": "FAQPage",
              mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.r } })),
            },
          ],
        }}
      />
      <header className="bg-gradient-to-br from-indigo-700 via-violet-700 to-fuchsia-700 px-4 py-10 sm:px-6 sm:py-14">
        <div className="mx-auto max-w-3xl">
          <Link href="/" className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-white">
            <CapIcon className="h-5 w-5 shrink-0" />
            Stages au Maroc
          </Link>
          <h1 className="mt-6 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Adaptez votre CV à chaque offre de stage, en un clic
          </h1>
          <p className="mt-3 max-w-2xl text-base text-indigo-100">
            L&apos;IA reformule votre CV avec les mots-clés de l&apos;offre visée, en gardant vos sections et votre
            structure. Sans jamais inventer d&apos;expérience. 3 adaptations offertes chaque semaine.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href={`/inscription?suivant=${encodeURIComponent("/mon-espace/nouveau-cv")}`}
              className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-indigo-700 shadow-md transition hover:bg-indigo-50"
            >
              <SparkleIcon className="h-4 w-4" />
              Créer mon compte gratuit
            </Link>
            <Link
              href="/mon-espace"
              rel="nofollow"
              prefetch={false}
              className="inline-flex items-center rounded-full border border-white/40 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              J&apos;ai déjà un compte
            </Link>
            <Link
              href="/tarifs"
              className="inline-flex items-center rounded-full px-4 py-3 text-sm font-semibold text-white underline-offset-4 hover:underline"
            >
              Voir nos offres
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <section>
          <h2 className="text-xl font-bold text-gray-900">Comment ça marche</h2>
          <ol className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {ETAPES.map((e, k) => (
              <li key={e.titre} className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">
                  {k + 1}
                </span>
                <h3 className="mt-2 font-semibold text-gray-900">{e.titre}</h3>
                <p className="mt-1 text-sm leading-relaxed text-gray-600">{e.texte}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-10 rounded-xl border border-indigo-100 bg-indigo-50 p-5 sm:p-6">
          <h2 className="text-lg font-bold text-gray-900">Ce que l&apos;IA fait, et ce qu&apos;elle ne fait pas</h2>
          <ul className="mt-3 space-y-2 text-sm text-gray-700">
            {[
              "Réécrit votre profil et le titre du CV pour le poste visé",
              "Met en avant les expériences, projets et compétences liés à l'offre",
              "Vous signale les compétences demandées qui manquent à votre CV",
              "Ne crée aucune entreprise, date, diplôme ou compétence absents de votre CV",
            ].map((t) => (
              <li key={t} className="flex gap-2">
                <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-bold text-gray-900">Questions fréquentes</h2>
          <div className="mt-4 space-y-3">
            {FAQ.map((f) => (
              <details key={f.q} className="group rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                <summary className="cursor-pointer list-none font-semibold text-gray-900 marker:hidden">
                  {f.q}
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-gray-600">{f.r}</p>
              </details>
            ))}
          </div>
          <p className="mt-4 text-sm text-gray-500">
            Voir aussi la{" "}
            <Link href="/politique-confidentialite" className="text-indigo-600 hover:underline">
              politique de confidentialité
            </Link>
            .
          </p>
        </section>

        <section className="mt-10 rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-gray-200">
          <h2 className="text-lg font-bold text-gray-900">Prêt à postuler ?</h2>
          <p className="mt-1 text-sm text-gray-600">
            Trouvez une offre parmi les stages publiés chaque jour, puis adaptez votre CV en un clic.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <Link
              href={`/inscription?suivant=${encodeURIComponent("/mon-espace/nouveau-cv")}`}
              className="rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:shadow-lg"
            >
              Créer mon compte gratuit
            </Link>
            <Link
              href="/"
              className="rounded-full border-2 border-indigo-200 px-6 py-3 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
            >
              Voir les offres de stage
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
