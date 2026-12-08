import type { Metadata } from "next";
import Link from "next/link";
import { exigerEtudiant } from "@/lib/session-page";
import { statutPremium } from "@/lib/premium";
import {
  NOM_PACK,
  PACK_DUREE_JOURS,
  PACK_PRIX_MAD,
  QUOTA_GRATUIT_MOIS,
  SERVICE_CANDIDATURES,
  SERVICE_NOM,
  SERVICE_PRIX_MAD,
} from "@/lib/premium-config";
import { CheckIcon } from "@/components/icons";
import { boutonPrincipal } from "@/components/espace/ui";

export const metadata: Metadata = { title: NOM_PACK };

const dateFr = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Casablanca" });

export default async function Page(props: PageProps<"/mon-espace/premium">) {
  const e = await exigerEtudiant("/mon-espace/premium");
  const sp = await props.searchParams;
  const statut = await statutPremium(e.id);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{NOM_PACK}</h1>
        <p className="mt-1 text-sm text-gray-600">
          Stage PFE, stage d&apos;été, pré-embauche ou premier emploi : postulez à autant d&apos;offres que vous voulez,
          avec un CV et une lettre adaptés à chacune.
        </p>
      </div>

      {sp.whatsapp === "indisponible" ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Le contact WhatsApp n&apos;est pas encore disponible. Écrivez-nous depuis la page{" "}
          <Link href="/contact" className="underline">
            Contact
          </Link>
          .
        </p>
      ) : null}

      {statut.premium && statut.jusqua ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <p className="font-semibold">
            Votre {NOM_PACK} est actif jusqu&apos;au {dateFr(statut.jusqua)}.
          </p>
          <p className="mt-1">
            Vous pouvez le prolonger de {PACK_DUREE_JOURS} jours à tout moment : les jours restants sont conservés. Nous
            vous préviendrons par email avant la fin.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-700">
          Version gratuite : <strong>{statut.restantes}</strong> adaptation{statut.restantes === 1 ? "" : "s"} restante
          {statut.restantes === 1 ? "" : "s"} sur {QUOTA_GRATUIT_MOIS} ce mois-ci (remise à zéro le 1er du mois).
        </div>
      )}

      <section className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold text-gray-900">{NOM_PACK}</h2>
          <p className="text-2xl font-extrabold text-indigo-700">
            {PACK_PRIX_MAD} MAD <span className="text-sm font-medium text-gray-500">/ {PACK_DUREE_JOURS} jours</span>
          </p>
        </div>
        <ul className="mt-4 space-y-2 text-sm text-gray-700">
          {[
            "Adaptations de CV illimitées, pour tous les types de stage",
            "Une lettre de motivation rédigée pour chaque offre, modifiable et en PDF",
            "Toujours sans invention : uniquement à partir de votre parcours réel",
            "Sans engagement : aucun renouvellement automatique",
          ].map((t) => (
            <li key={t} className="flex gap-2">
              <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
              {t}
            </li>
          ))}
        </ul>
        <div className="mt-5 border-t border-gray-100 pt-5">
          <h3 className="text-sm font-semibold text-gray-900">Comment souscrire</h3>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-gray-700">
            <li>Écrivez-nous sur WhatsApp : le message est pré-rempli avec votre compte.</li>
            <li>Nous vous indiquons comment régler les {PACK_PRIX_MAD} MAD (virement, Cash Plus, Wafacash…).</li>
            <li>Votre Pack est activé dès réception, et vous recevez un email de confirmation.</li>
          </ol>
          {/* prefetch désactivé : la route redirige vers WhatsApp */}
          <a href="/api/whatsapp?sujet=premium" rel="nofollow" className={`${boutonPrincipal} mt-4`}>
            {statut.premium ? "Prolonger via WhatsApp" : "Souscrire via WhatsApp"}
          </a>
        </div>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-gray-900">Pas le temps de postuler ?</h2>
        <p className="mt-1 text-sm text-gray-700">
          Avec « {SERVICE_NOM} », nous envoyons <strong>{SERVICE_CANDIDATURES} candidatures</strong> pour vous sur les
          offres des domaines de votre choix, pour <strong>{SERVICE_PRIX_MAD} MAD</strong>. Vous suivez chaque envoi
          depuis votre espace.
        </p>
        <Link href="/mon-espace/candidatures" className="mt-3 inline-block text-sm font-semibold text-indigo-600 hover:underline">
          Découvrir le service →
        </Link>
      </section>
    </div>
  );
}
