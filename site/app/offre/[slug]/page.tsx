import { notFound } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import type { Metadata } from "next";
import { getOffreBySlug, getOffresSimilaires, getContexteOffre, estIndexable, OFFRE_RECENTE_JOURS } from "@/lib/db";
import { competencesCitees } from "@/lib/competences";
import { verifierEntreprise } from "@/lib/coherence";
import { slugifyLibre } from "@/lib/slug";
import ShareButton from "@/components/ShareButton";
import { ChatIcon, CoinIcon } from "@/components/icons";
import FavoriButton from "@/components/FavoriButton";
import { siteUrl } from "@/lib/site-url";
import { infoVille } from "@/lib/geo-maroc";
import JsonLd from "@/components/JsonLd";


const FENETRE_STYLE: Record<string, string> = {
  NOUVEAU: "bg-emerald-100 text-emerald-800 ring-emerald-600/20",
  OUVERTE: "bg-teal-50 text-teal-700 ring-teal-600/20",
  ROUVERTE: "bg-sky-50 text-sky-700 ring-sky-600/20",
  VIVIER: "bg-amber-50 text-amber-800 ring-amber-600/20",
  "AGÉE": "bg-gray-100 text-gray-600 ring-gray-500/20",
  INCONNUE: "bg-gray-50 text-gray-500 ring-gray-400/20",
};

function Badge({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${className}`}
    >
      {children}
    </span>
  );
}

function formatDate(iso: string | null): string {
  if (!iso) return "Date de publication non précisée";
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `Publiée le ${d}/${m}/${y}`;
}

export async function generateMetadata(props: PageProps<"/offre/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const offre = await getOffreBySlug(slug);
  if (!offre) return { title: "Offre introuvable" };

  // Titre et description pensés pour le résultat Google : poste, entreprise
  // et ville (requêtes du type « stage data casablanca »), puis un résumé
  // factuel avant l'extrait de l'annonce (souvent un texte de présentation
  // générique de l'entreprise, peu engageant seul).
  const villeConnue = offre.ville && !offre.ville.startsWith("Maroc") ? offre.ville : null;
  const title = `${offre.poste} — ${offre.entite || "Stage"}${villeConnue ? `, ${villeConnue}` : ""}`;
  const source = (offre.texte || offre.description || "").replace(/\s+/g, " ").trim();
  const resume = [
    offre.type_stage && !/non précisé/i.test(offre.type_stage) ? `Stage ${offre.type_stage}` : "Stage",
    villeConnue ? `à ${villeConnue}` : "au Maroc",
    offre.entite ? `chez ${offre.entite}` : "",
    offre.domaine ? `(${offre.domaine})` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const brut = source ? `${resume}. ${source}` : `${resume}. Offre publiée sur ${offre.source || "le web"}, candidature sur le site d'origine.`;
  const description = brut.length > 158 ? `${brut.slice(0, 158).replace(/\s\S*$/, "")}…` : brut;

  return {
    title,
    description,
    alternates: { canonical: `/offre/${offre.slug}` },
    // Offre périmée : la page reste consultable mais n'est plus proposée à
    // Google (les pages expirées diluaient l'indexation des offres actives).
    ...(estIndexable(offre) ? {} : { robots: { index: false, follow: true } }),
    openGraph: { title, description, type: "article" },
    twitter: { card: "summary", title, description },
  };
}

function JobPostingJsonLd({ offre }: { offre: NonNullable<Awaited<ReturnType<typeof getOffreBySlug>>> }) {
  if (!offre.date_pub_iso || !estIndexable(offre)) {
    return null;
  }
  // Pas de date d'expiration dans les sources : publication + 30 j, prolongée
  // tant que l'offre est revue en ligne (dernier relevé + 14 j). Avant, une
  // offre de plus de 30 jours, encore ouverte, était marquée expirée.
  const fin = new Date(`${offre.date_pub_iso}T23:59:59Z`);
  fin.setUTCDate(fin.getUTCDate() + OFFRE_RECENTE_JOURS);
  const vue = new Date(offre.derniere_verification);
  vue.setUTCDate(vue.getUTCDate() + 14);
  if (vue > fin) fin.setTime(vue.getTime());

  const villeConnue = offre.ville && !offre.ville.startsWith("Maroc") ? offre.ville : null;
  const geo = infoVille(villeConnue);
  // streetAddress et baseSalary volontairement absents : les annonces ne les
  // donnent pas, et Google sanctionne les valeurs inventées.
  const json = {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: offre.poste,
    description: offre.texte || offre.description || offre.poste,
    datePosted: offre.date_pub_iso,
    validThrough: fin.toISOString(),
    employmentType: "INTERN",
    ...(offre.domaine ? { industry: offre.domaine } : {}),
    ...(competencesCitees(offre.texte || offre.description || "").length
      ? { skills: competencesCitees(offre.texte || offre.description || "").join(", ") }
      : {}),
    hiringOrganization: { "@type": "Organization", name: offre.entite || "Non précisé" },
    jobLocation: {
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        ...(villeConnue ? { addressLocality: villeConnue } : {}),
        ...(geo ? { addressRegion: geo.region } : {}),
        ...(geo?.codePostal ? { postalCode: geo.codePostal } : {}),
        addressCountry: "MA",
      },
    },
    // La candidature se fait sur le site d'origine (LinkedIn, Rekrute...),
    // pas ici : directApply doit être false (true = déclaration trompeuse).
    directApply: false,
    url: `${siteUrl}/offre/${offre.slug}`,
  };
  return <JsonLd data={json} />;
}

export default async function OffreDetailPage(props: PageProps<"/offre/[slug]">) {
  // Next 16 (Cache Components) : force le rendu à chaque requête, comme la
  // page d'accueil — une offre peut être retirée de la base entre deux
  // visites (cf. db_sync.py), la page ne doit jamais être figée au build.
  await connection();
  const { slug } = await props.params;
  const offre = await getOffreBySlug(slug);
  if (!offre) notFound();

  const style = FENETRE_STYLE[offre.fenetre] ?? FENETRE_STYLE.INCONNUE;
  const [similaires, contexte] = await Promise.all([getOffresSimilaires(offre), getContexteOffre(offre)]);
  const villeLien = offre.ville && !offre.ville.startsWith("Maroc") ? offre.ville : null;
  const competences = competencesCitees(offre.texte || offre.description || "");
  const coherence = verifierEntreprise(offre.entite, offre.texte || offre.description || "");
  const joursEnLigne = Math.max(
    0,
    Math.floor((Date.now() - new Date(offre.date_pub_iso ?? offre.premiere_detection).getTime()) / 86_400_000)
  );

  return (
    <div className="flex min-h-full flex-col bg-gray-50">
      <JobPostingJsonLd offre={offre} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Stages au Maroc", item: siteUrl },
            ...(villeLien
              ? [{ "@type": "ListItem", position: 2, name: `Stages à ${villeLien}`, item: `${siteUrl}/stages/${slugifyLibre(villeLien)}` }]
              : []),
            { "@type": "ListItem", position: villeLien ? 3 : 2, name: offre.poste, item: `${siteUrl}/offre/${offre.slug}` },
          ],
        }}
      />

      <header className="bg-gradient-to-br from-indigo-700 via-violet-700 to-fuchsia-700 px-4 py-6 sm:px-6">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <Link href="/" className="text-sm text-indigo-100 hover:text-white">
            ← Retour à toutes les offres
          </Link>
          <Link
            href="/contact"
            className="inline-flex items-center gap-1.5 text-sm text-indigo-100 hover:text-white"
          >
            <ChatIcon className="h-4 w-4 shrink-0" />
            Nous contacter
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6">
        {offre.archivee ? (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-semibold">Cette offre a expiré</p>
            <p className="mt-1">
              Elle n&apos;est plus listée sur le site et a probablement été pourvue. Consultez les
              offres similaires ci-dessous ou{" "}
              <Link href="/" className="font-medium underline">
                toutes les offres actuelles
              </Link>
              .
            </p>
          </div>
        ) : null}

        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">{offre.poste}</h1>
            <div className="flex items-center gap-3">
              <FavoriButton slug={offre.slug} avecTexte />
              <Badge className={style}>{offre.fenetre}</Badge>
            </div>
          </div>

          <p className="mt-2 text-base text-gray-600">
            <span className="font-semibold text-gray-800">{offre.entite || "Entreprise non précisée"}</span>
            {offre.ville ? <span> · {offre.ville}</span> : null}
          </p>

          <div className="mt-4 flex flex-wrap gap-1.5">
            <Badge className="bg-indigo-50 text-indigo-700 ring-indigo-600/20">
              {offre.domaine || "Autre"}
            </Badge>
            {offre.type_stage && offre.type_stage !== "Non précisé" ? (
              <Badge className="bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-600/20">
                {offre.type_stage}
              </Badge>
            ) : null}
            {offre.duree ? (
              <Badge className="bg-gray-50 text-gray-600 ring-gray-400/20">{offre.duree}</Badge>
            ) : null}
            {offre.indemnite ? (
              <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-600/20">
                <CoinIcon className="h-3.5 w-3.5" />
                {offre.indemnite}
              </Badge>
            ) : null}
          </div>

          {/* Contenu propre au site : compétences repérées dans l'annonce et
              chiffres tirés de notre base (rien n'est déduit ni inventé). */}
          <section className="mt-6 rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-indigo-800">En bref</h2>
            {competences.length ? (
              <div className="mt-3">
                <p className="text-xs font-medium text-gray-600">Compétences citées dans l&apos;annonce</p>
                <ul className="mt-1.5 flex flex-wrap gap-1.5">
                  {competences.map((c) => (
                    <li key={c} className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200">
                      {c}
                    </li>
                  ))}
                </ul>
                {offre.archivee ? null : (
                  <p className="mt-2 text-xs text-gray-600">
                    Votre CV les met-il en avant ?{" "}
                    <Link
                      href={`/mon-espace/adapter?offre=${encodeURIComponent(offre.slug)}`}
                      rel="nofollow"
                      prefetch={false}
                      className="font-medium text-indigo-700 underline"
                    >
                      Adaptez-le à cette offre
                    </Link>{" "}
                    : 3 adaptations gratuites par semaine.
                  </p>
                )}
              </div>
            ) : null}
            {!coherence.coherente ? (
              <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-sm text-amber-900">
                Annonce publiée par <strong>{offre.entite}</strong>, mais sa description présente{" "}
                <strong>{coherence.entrepriseTexte}</strong> : il peut s&apos;agir d&apos;un intermédiaire ou d&apos;une erreur
                de l&apos;annonceur. Vérifiez l&apos;entreprise sur l&apos;annonce d&apos;origine avant de postuler.
              </p>
            ) : null}
            <ul className="mt-3 space-y-1 text-sm text-gray-700">
              <li>
                {offre.archivee
                  ? "Offre retirée de son site d'origine."
                  : `En ligne depuis ${joursEnLigne} jour${joursEnLigne > 1 ? "s" : ""}, toujours disponible au dernier relevé (${new Date(offre.derniere_verification).toLocaleDateString("fr-FR", { dateStyle: "long", timeZone: "Africa/Casablanca" })}).`}
              </li>
              {offre.entite && coherence.coherente && contexte.entreprise > 1 ? (
                <li>
                  {offre.entite} propose actuellement{" "}
                  <Link href={`/entreprises/${slugifyLibre(offre.entite)}`} className="font-medium text-indigo-700 hover:underline">
                    {contexte.entreprise} offres de stage
                  </Link>{" "}
                  sur le site.
                </li>
              ) : null}
              {offre.domaine && villeLien && contexte.domaineVille > 0 ? (
                <li>
                  <Link href={`/domaine/${slugifyLibre(offre.domaine)}`} className="font-medium text-indigo-700 hover:underline">
                    {contexte.domaineVille} autre{contexte.domaineVille > 1 ? "s" : ""} stage{contexte.domaineVille > 1 ? "s" : ""} en {offre.domaine}
                  </Link>{" "}
                  à {villeLien} en ce moment.
                </li>
              ) : null}
            </ul>
          </section>

          {offre.texte || offre.description ? (
            <section className="mt-6">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
                Description de l&apos;offre
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-gray-700">
                {offre.texte || offre.description}
              </p>
            </section>
          ) : null}

          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-gray-100 pt-4 text-xs text-gray-400">
            <span>{formatDate(offre.date_pub_iso)}</span>
            <span>Source : {offre.source}</span>
            {offre.candidats != null ? <span>{offre.candidats} candidat(s) déjà postulé(s)</span> : null}
          </div>

          <a
            href={offre.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-8 flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:shadow-lg"
          >
            {offre.archivee
              ? "Voir l'annonce d'origine (peut ne plus être disponible)"
              : "Voir l'offre originale et postuler"}
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
              />
            </svg>
          </a>

          {offre.archivee ? null : (
            <Link
              href={`/mon-espace/adapter?offre=${encodeURIComponent(offre.slug)}`}
              // nofollow : sinon Google découvre ~700 URL privées (une par
              // offre) et y gaspille le temps d'exploration du site.
              rel="nofollow"
              prefetch={false}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border-2 border-indigo-200 bg-indigo-50 px-6 py-3 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100"
            >
              Adapter mon CV à cette offre avec l&apos;IA
            </Link>
          )}

          <div className="mt-3">
            <ShareButton titre={offre.poste} url={`${siteUrl}/offre/${offre.slug}`} />
          </div>
          <p className="mt-2 text-center text-xs text-gray-400">
            Vous quittez Stages au Maroc — la candidature se fait sur le site de l&apos;annonceur ({offre.source}).
          </p>
        </div>

        {similaires.length > 0 ? (
          <section className="mt-8">
            <h2 className="text-lg font-bold text-gray-900">Offres similaires</h2>
            <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {similaires.map((s) => (
                <li key={s.slug}>
                  <Link
                    href={`/offre/${s.slug}`}
                    className="block rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition hover:border-indigo-200 hover:shadow-md"
                  >
                    <span className="block text-sm font-semibold text-gray-900">{s.poste}</span>
                    <span className="mt-1 block text-xs text-gray-500">
                      {s.entite || "Entreprise non précisée"}
                      {s.ville ? ` · ${s.ville}` : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <p className="mt-6 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {offre.domaine ? (
            <Link href={`/domaine/${slugifyLibre(offre.domaine)}`} className="text-indigo-600 hover:underline">
              Tous les stages {offre.domaine} →
            </Link>
          ) : null}
          {villeLien ? (
            <Link href={`/stages/${slugifyLibre(villeLien)}`} className="text-indigo-600 hover:underline">
              Tous les stages à {villeLien} →
            </Link>
          ) : null}
        </p>
      </main>
    </div>
  );
}
