import type { Metadata } from "next";
import Link from "next/link";
import { exigerEtudiant } from "@/lib/session-page";
import { statutPremium } from "@/lib/premium";
import {
  FORMULES,
  QUOTA_GRATUIT_SEMAINE,
  SERVICE_CANDIDATURES,
  SERVICE_NOM,
  SERVICE_PRIX_MAD,
} from "@/lib/premium-config";
import GrilleFormules from "@/components/GrilleFormules";

export const metadata: Metadata = { title: "Offres Premium" };

const dateFr = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Casablanca" });

const pluriel = (n: number, mot: string) => `${n} ${mot}${n === 1 ? "" : "s"}`;

export default async function Page(props: PageProps<"/mon-espace/premium">) {
  const e = await exigerEtudiant("/mon-espace/premium");
  const sp = await props.searchParams;
  const statut = await statutPremium(e.id);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Nos offres</h1>
        <p className="mt-1 text-sm text-gray-600">
          Stage PFE, stage d&apos;été, pré-embauche ou premier emploi : un CV et une lettre adaptés à chaque offre. Sans
          engagement, aucun renouvellement automatique.{" "}
          <Link href="/tarifs" className="font-medium text-indigo-600 hover:underline">
            Comparatif détaillé et FAQ
          </Link>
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

      {statut.formule && statut.jusqua ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <p className="font-semibold">
            Votre offre {FORMULES[statut.formule].nom} est active jusqu&apos;au {dateFr(statut.jusqua)}
            {statut.packRestantes !== null ? ` : ${pluriel(statut.packRestantes, "adaptation")} restante${statut.packRestantes === 1 ? "" : "s"}.` : " : adaptations illimitées."}
          </p>
          <p className="mt-1">
            Renouvelez avant la fin pour conserver vos jours
            {statut.formule === "essentiel" ? " et vos adaptations restantes" : ""}. Nous vous préviendrons par email
            avant la fin.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-700">
          Offre Gratuit : <strong>{statut.restantesSemaine}</strong> adaptation{statut.restantesSemaine === 1 ? "" : "s"}{" "}
          restante{statut.restantesSemaine === 1 ? "" : "s"} sur {QUOTA_GRATUIT_SEMAINE} cette semaine (remise à zéro
          lundi).
        </div>
      )}

      <div className="pt-3">
        <GrilleFormules statut={statut} />
      </div>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 text-sm text-gray-700 shadow-sm sm:p-6">
        <h2 className="text-base font-semibold text-gray-900">Comment souscrire</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>Cliquez sur l&apos;offre choisie : WhatsApp s&apos;ouvre avec un message pré-rempli (offre et compte).</li>
          <li>Nous vous indiquons comment régler (virement, Cash Plus, Wafacash…).</li>
          <li>Nous activons votre offre dès réception du paiement ; vous recevez un email de confirmation.</li>
        </ol>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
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
