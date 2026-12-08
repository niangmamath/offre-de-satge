import type { Metadata } from "next";
import Link from "next/link";
import { exigerEtudiant } from "@/lib/session-page";
import { listerDocuments } from "@/lib/cv";
import { lirePreferences } from "@/lib/etudiants";
import { listerCommandesEtudiant, referenceCommande, type StatutCommande } from "@/lib/candidatures";
import { SERVICE_CANDIDATURES, SERVICE_NOM, SERVICE_PRIX_MAD } from "@/lib/premium-config";
import FormulaireCommande from "@/components/espace/FormulaireCommande";
import { CheckIcon } from "@/components/icons";

export const metadata: Metadata = { title: SERVICE_NOM };

const dateFr = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Casablanca" });

const STATUTS: Record<StatutCommande, { libelle: string; style: string }> = {
  demandee: { libelle: "En attente de paiement", style: "bg-amber-50 text-amber-800 ring-amber-600/20" },
  en_cours: { libelle: "En cours", style: "bg-indigo-50 text-indigo-700 ring-indigo-600/20" },
  terminee: { libelle: "Terminée", style: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  annulee: { libelle: "Annulée", style: "bg-gray-100 text-gray-600 ring-gray-500/20" },
};

export default async function Page(props: PageProps<"/mon-espace/candidatures">) {
  const e = await exigerEtudiant("/mon-espace/candidatures");
  const sp = await props.searchParams;
  const [commandes, docs, prefs] = await Promise.all([
    listerCommandesEtudiant(e.id),
    listerDocuments(e.id),
    lirePreferences(e.id),
  ]);
  const bases = docs.filter((d) => d.type === "base" && d.statut === "termine").map((d) => ({ id: d.id, titre: d.titre }));

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{SERVICE_NOM}</h1>
        <p className="mt-1 text-sm text-gray-600">
          Pas le temps de postuler ? Nous envoyons vos candidatures à votre place.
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

      <section className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold text-gray-900">{SERVICE_CANDIDATURES} candidatures envoyées pour vous</h2>
          <p className="text-2xl font-extrabold text-indigo-700">{SERVICE_PRIX_MAD} MAD</p>
        </div>
        <ul className="mt-4 space-y-2 text-sm text-gray-700">
          {[
            "Vous choisissez les domaines (et la ville si vous voulez)",
            "Nous sélectionnons les offres qui correspondent à votre CV",
            "Nous postulons en votre nom avec votre CV, adapté à chaque offre",
            "Vous suivez chaque candidature envoyée ici, avec l'offre et l'entreprise",
          ].map((t) => (
            <li key={t} className="flex gap-2">
              <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
              {t}
            </li>
          ))}
        </ul>
        <div className="mt-5 border-t border-gray-100 pt-5">
          {bases.length ? (
            <FormulaireCommande bases={bases} domainesInitiaux={prefs.domaines} villeInitiale={prefs.ville} />
          ) : (
            <p className="text-sm text-gray-700">
              Déposez d&apos;abord votre CV :{" "}
              <Link href="/mon-espace/nouveau-cv" className="font-semibold text-indigo-600 hover:underline">
                déposer mon CV
              </Link>
              .
            </p>
          )}
        </div>
      </section>

      {commandes.length ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Mes commandes</h2>
          {commandes.map((c) => (
            <div key={c.id} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="text-sm">
                  <p className="font-semibold text-gray-900">
                    {referenceCommande(c.id)} · {c.envoyees}/{c.quantite} candidatures envoyées
                  </p>
                  <p className="text-gray-600">
                    {c.domaines.join(", ") || "Tous domaines"}
                    {c.villes ? ` · ${c.villes}` : ""} · commandée le {dateFr(c.cree_le)}
                  </p>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUTS[c.statut].style}`}>
                  {STATUTS[c.statut].libelle}
                </span>
              </div>
              {c.statut === "demandee" ? (
                <p className="mt-2 text-sm text-gray-700">
                  Finalisez le paiement sur WhatsApp pour lancer la commande :{" "}
                  <a href={`/api/whatsapp?sujet=candidatures&commande=${c.id}`} rel="nofollow" className="font-semibold text-indigo-600 hover:underline">
                    ouvrir WhatsApp
                  </a>
                  .
                </p>
              ) : null}
              {c.statut !== "demandee" ? (
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100">
                  <div className="h-full rounded-full bg-indigo-500" style={{ width: `${Math.min(100, (c.envoyees / c.quantite) * 100)}%` }} />
                </div>
              ) : null}
              {c.candidatures.length ? (
                <ul className="mt-3 divide-y divide-gray-100 text-sm">
                  {c.candidatures.map((x) => (
                    <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span>
                        {x.offre_slug ? (
                          <Link href={`/offre/${x.offre_slug}`} className="font-medium text-gray-900 hover:text-indigo-700">
                            {x.poste}
                          </Link>
                        ) : x.lien ? (
                          <a href={x.lien} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-gray-900 hover:text-indigo-700">
                            {x.poste}
                          </a>
                        ) : (
                          <span className="font-medium text-gray-900">{x.poste}</span>
                        )}
                        {x.entreprise ? <span className="text-gray-500"> · {x.entreprise}</span> : null}
                        {x.note ? <span className="block text-xs text-gray-500">{x.note}</span> : null}
                      </span>
                      <span className="text-xs text-gray-400">{dateFr(x.envoyee_le)}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}
