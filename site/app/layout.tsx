import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";
import { siteUrl } from "@/lib/site-url";
import JsonLd from "@/components/JsonLd";

// Google AdSense — publisher client ID. Balise <script async> brute, comme
// le recommande AdSense : le composant <Script> de Next ajoute un attribut
// data-nscript que le script AdSense signale en console. `async` ne bloque
// pas l'affichage ; React place la balise dans <head> et ne la charge qu'une
// fois.
const ADSENSE_CLIENT = "ca-pub-7092087136703483";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Adresse publique : cf. lib/site-url.ts.

const title = "Stages au Maroc — offres PFE 2026-2027, pré-embauche, été";
const description =
  "Veille automatisée des offres de stage au Maroc : PFE 2026-2027, pré-embauche, stages d'été et initiation. Toutes villes (Casablanca, Rabat, Tanger, Marrakech, Agadir, Fès) et tous domaines (informatique, data, ingénierie, finance, marketing, RH, audit). Mis à jour en continu depuis LinkedIn, Rekrute.com et Stagiaires.ma.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: title, template: "%s · Stages au Maroc" },
  description,
  keywords: [
    "stage Maroc", "stage PFE Maroc", "stage PFE 2027", "stage PFE 2026-2027",
    "offre de stage", "stagiaire Maroc", "stage pré-embauche Maroc",
    "stage été Maroc", "emploi stage étudiant",
    "stage Casablanca", "stage Rabat", "stage Tanger", "stage Marrakech",
  ],
  openGraph: {
    title,
    description,
    url: siteUrl,
    siteName: "Stages au Maroc",
    locale: "fr_MA",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
  robots: { index: true, follow: true },
  alternates: {
    canonical: "/",
    types: { "application/rss+xml": "/feed.xml" },
  },
  // Meta tag dedie a la verification du compte AdSense. Complement du
  // script adsbygoogle.js (dans <head>, cf. RootLayout) — AdSense cherche
  // l'un OU l'autre lors de la validation initiale du site ; avoir les
  // deux evite les faux negatifs quand le crawler arrive avant que le
  // JS externe soit injecte par Next.
  other: { "google-adsense-account": "ca-pub-7092087136703483" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script
          async
          src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`}
          crossOrigin="anonymous"
        />
      </head>
      <body className="min-h-full flex flex-col">
        {/* Identité du site, lue par Google et les moteurs de réponse IA. */}
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "Organization",
                "@id": `${siteUrl}/#organisation`,
                name: "Stages au Maroc",
                url: siteUrl,
                logo: `${siteUrl}/icon.svg`,
                description,
                areaServed: { "@type": "Country", name: "Maroc" },
              },
              {
                "@type": "WebSite",
                "@id": `${siteUrl}/#site`,
                name: "Stages au Maroc",
                url: siteUrl,
                inLanguage: "fr-MA",
                publisher: { "@id": `${siteUrl}/#organisation` },
                potentialAction: {
                  "@type": "SearchAction",
                  target: { "@type": "EntryPoint", urlTemplate: `${siteUrl}/?q={search_term_string}` },
                  "query-input": "required name=search_term_string",
                },
              },
            ],
          }}
        />
        {children}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
