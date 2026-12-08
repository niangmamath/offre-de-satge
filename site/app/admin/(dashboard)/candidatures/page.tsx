import Link from "next/link";
import { listerCommandesAdmin, referenceCommande } from "@/lib/candidatures";
import { ActionsCommande } from "@/components/AdminCommandeActions";

export const dynamic = "force-dynamic";

const dateHeure = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Casablanca" });

const LIBELLES: Record<string, string> = {
  demandee: "En attente de paiement",
  en_cours: "En cours",
  terminee: "Terminée",
  annulee: "Annulée",
};

export default async function AdminCandidaturesPage() {
  const commandes = await listerCommandesAdmin();
  const enCours = commandes.filter((c) => c.statut === "en_cours").length;
  const attente = commandes.filter((c) => c.statut === "demandee").length;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold text-gray-900">
        On postule pour vous ({enCours} en cours, {attente} en attente de paiement)
      </h1>
      <p className="text-sm text-gray-600">
        Quand l&apos;étudiant a payé sur WhatsApp (il indique la référence C-…), cliquez sur « Paiement reçu → démarrer ».
        Ouvrez ensuite la commande pour voir les offres qui correspondent à son CV et marquer chaque envoi.
      </p>
      {commandes.length === 0 ? (
        <p className="rounded-xl border border-dashed border-gray-300 p-10 text-center text-sm text-gray-500">Aucune commande pour l&apos;instant.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {commandes.map((c) => (
            <li
              key={c.id}
              className={`rounded-xl border bg-white p-4 shadow-sm ${c.statut === "en_cours" ? "border-indigo-300" : c.statut === "demandee" ? "border-amber-300" : "border-gray-200 opacity-70"}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="text-sm">
                  <Link href={`/admin/candidatures/${c.id}`} className="font-semibold text-indigo-700 hover:underline">
                    {referenceCommande(c.id)} · {c.email}
                  </Link>
                  <p className="text-gray-600">
                    {LIBELLES[c.statut]} · {c.envoyees}/{c.quantite} envoyées · {c.domaines.join(", ") || "tous domaines"}
                    {c.villes ? ` · ${c.villes}` : ""}
                  </p>
                  <p className="text-xs text-gray-500">Commandée le {dateHeure(c.cree_le)}</p>
                </div>
                <ActionsCommande commandeId={c.id} statut={c.statut} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
