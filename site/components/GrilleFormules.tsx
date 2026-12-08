import Link from "next/link";
import { CheckIcon } from "@/components/icons";
import {
  DUREE_JOURS,
  FORMULES,
  LIMITE_CV_PAR_JOUR,
  QUOTA_GRATUIT_SEMAINE,
  prixParAdaptation,
  type Formule,
  type StatutPremium,
} from "@/lib/premium-config";

// Les trois formules côte à côte. Utilisée sur la page publique /tarifs et
// dans l'espace étudiant (/mon-espace/premium), où les boutons tiennent
// compte de l'abonnement en cours.

type Carte = {
  id: "gratuit" | Formule;
  nom: string;
  prix: string;
  periode: string;
  accroche: string;
  pourQui: string;
  points: string[];
  limites: string;
  badge?: string;
  miseEnAvant?: boolean;
};

const CARTES: Carte[] = [
  {
    id: "gratuit",
    nom: "Gratuit",
    prix: "0 MAD",
    periode: "pour toujours",
    accroche: "Pour découvrir l'outil",
    pourQui: "Vous postulez à quelques offres par semaine.",
    points: [
      `${QUOTA_GRATUIT_SEMAINE} adaptations de CV par semaine`,
      "Analyse de chaque offre : points forts, compétences manquantes",
      "CV modifiable et export PDF",
      "Alertes email des nouvelles offres",
    ],
    limites: "Remise à zéro chaque lundi. Pas de lettre de motivation.",
  },
  {
    id: "essentiel",
    nom: FORMULES.essentiel.nom,
    prix: `${FORMULES.essentiel.prix} MAD`,
    periode: `${DUREE_JOURS} jours`,
    accroche: `Soit ${prixParAdaptation()} MAD par candidature`,
    pourQui: "Vous postulez à environ une offre par jour.",
    points: [
      `${FORMULES.essentiel.adaptations} adaptations de CV sur ${DUREE_JOURS} jours`,
      "Une lettre de motivation pour chaque offre, modifiable et en PDF",
      "Tout ce qui est inclus dans l'offre Gratuit",
      `Toujours au minimum vos ${QUOTA_GRATUIT_SEMAINE} adaptations gratuites par semaine`,
    ],
    limites: `Adaptations non utilisées perdues à la fin des ${DUREE_JOURS} jours, sauf si vous renouvelez avant.`,
    badge: "Recommandé",
    miseEnAvant: true,
  },
  {
    id: "illimite",
    nom: FORMULES.illimite.nom,
    prix: `${FORMULES.illimite.prix} MAD`,
    periode: `${DUREE_JOURS} jours`,
    accroche: `Moins de ${Math.ceil(FORMULES.illimite.prix / DUREE_JOURS)} MAD par jour`,
    pourQui: "Saison des PFE : vous postulez partout, sans compter.",
    points: [
      `Adaptations de CV illimitées pendant ${DUREE_JOURS} jours`,
      "Une lettre de motivation pour chaque offre, modifiable et en PDF",
      "Tout ce qui est inclus dans l'offre Gratuit",
      "Passage depuis Essentiel à tout moment : vos jours restants sont conservés",
    ],
    limites: `Usage personnel : ${LIMITE_CV_PAR_JOUR} CV par jour au maximum, pour éviter les abus.`,
    badge: "Le plus complet",
  },
];

function bouton(c: Carte, statut: StatutPremium | null): { href: string; texte: string; externe: boolean } | null {
  if (c.id === "gratuit") {
    return statut
      ? { href: "/mon-espace/adapter", texte: "Adapter mon CV", externe: false }
      : { href: `/inscription?suivant=${encodeURIComponent("/mon-espace/nouveau-cv")}`, texte: "Commencer gratuitement", externe: false };
  }
  // Illimité en cours : l'Essentiel n'apporterait rien (et le remplacerait).
  if (statut?.formule === "illimite" && c.id === "essentiel") return null;
  const href = `/api/whatsapp?sujet=premium&formule=${c.id}`;
  if (statut?.formule === c.id) return { href, texte: "Renouveler via WhatsApp", externe: true };
  if (statut?.formule === "essentiel" && c.id === "illimite") return { href, texte: "Passer à l'Illimité", externe: true };
  return { href, texte: `Choisir ${c.nom}`, externe: true };
}

export default function GrilleFormules({ statut = null }: { statut?: StatutPremium | null }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {CARTES.map((c) => {
        const b = bouton(c, statut);
        const actuelle = statut ? (c.id === "gratuit" ? !statut.premium : statut.formule === c.id) : false;
        const classeBouton = `mt-5 inline-flex w-full items-center justify-center rounded-full px-5 py-2.5 text-sm font-semibold transition ${
          c.miseEnAvant
            ? "bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm hover:shadow-md"
            : "border border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-50"
        }`;
        return (
          <section
            key={c.id}
            className={`relative flex flex-col rounded-2xl bg-white p-5 shadow-sm sm:p-6 ${
              c.miseEnAvant ? "border-2 border-indigo-500 md:-my-2 md:py-8 md:shadow-lg" : "border border-gray-200"
            }`}
          >
            {c.badge ? (
              <span
                className={`absolute -top-3 left-5 rounded-full px-3 py-0.5 text-xs font-semibold ${
                  c.miseEnAvant ? "bg-indigo-600 text-white" : "bg-gray-900 text-white"
                }`}
              >
                {c.badge}
              </span>
            ) : null}
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-lg font-bold text-gray-900">{c.nom}</h3>
              {actuelle ? (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">Votre offre</span>
              ) : null}
            </div>
            <p className="mt-2">
              <span className="text-3xl font-extrabold text-gray-900">{c.prix}</span>{" "}
              <span className="text-sm text-gray-500">/ {c.periode}</span>
            </p>
            <p className="mt-1 text-sm font-medium text-indigo-700">{c.accroche}</p>
            <p className="mt-3 text-sm text-gray-600">{c.pourQui}</p>
            <ul className="mt-4 flex-1 space-y-2 text-sm text-gray-700">
              {c.points.map((t) => (
                <li key={t} className="flex gap-2">
                  <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 rounded-lg bg-gray-50 p-2.5 text-xs text-gray-600">
              <span className="font-semibold text-gray-700">À savoir : </span>
              {c.limites}
            </p>
            {!b ? (
              <p className="mt-5 rounded-full bg-gray-100 px-5 py-2.5 text-center text-sm font-medium text-gray-500">
                Déjà inclus dans votre offre Illimité
              </p>
            ) : b.externe ? (
              // Lien simple (pas de prefetch) : la route redirige vers WhatsApp.
              <a href={b.href} rel="nofollow" className={classeBouton}>
                {b.texte}
              </a>
            ) : (
              <Link href={b.href} className={classeBouton}>
                {b.texte}
              </Link>
            )}
          </section>
        );
      })}
    </div>
  );
}
