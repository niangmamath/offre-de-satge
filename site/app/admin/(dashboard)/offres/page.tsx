import Link from "next/link";
import { getAllOffresAdmin, getOffresIncoherentes } from "@/lib/db";
import AdminOffreActions from "@/components/AdminOffreActions";

// Admin : jamais pre-rendu au build (DB chargee, auth cote cookie,
// contenu qui change en continu). Sans ce flag Next tentait de rendre
// cette page lors de `next build` et timeout sur Neon cold start.
export const dynamic = "force-dynamic";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR");
}

export default async function AdminOffresPage() {
  const [offres, incoherentes] = await Promise.all([getAllOffresAdmin(), getOffresIncoherentes()]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Offres ({offres.length})</h1>
          <p className="mt-1 text-xs text-gray-500">
            Les modifications sur une offre scrapée (pas manuelle) peuvent être écrasées au
            prochain passage du scraping si l&apos;offre est toujours active sur sa source.
            Pour un retrait durable, utilisez « Masquer » ou « Supprimer ».
          </p>
        </div>
        <Link
          prefetch={false}
          href="/admin/offres/nouvelle"
          className="shrink-0 rounded-full bg-indigo-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-800"
        >
          + Ajouter une offre
        </Link>
      </div>

      {incoherentes.length ? (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <h2 className="text-sm font-semibold text-amber-900">
            À vérifier : entreprise incohérente ({incoherentes.length})
          </h2>
          <p className="mt-1 text-xs text-amber-800">
            L&apos;annonce est publiée au nom d&apos;une entreprise, mais sa description en présente une autre
            (intermédiaire, cabinet de recrutement ou erreur de l&apos;annonceur). La fiche publique affiche un avertissement ;
            vous pouvez corriger l&apos;entreprise ou masquer l&apos;offre.
          </p>
          <ul className="mt-3 divide-y divide-amber-100 text-sm">
            {incoherentes.map((o) => (
              <li key={o.url} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <Link
                    prefetch={false}
                    href={`/admin/offres/modifier?url=${encodeURIComponent(o.url)}`}
                    className="font-medium text-gray-900 hover:text-indigo-700"
                  >
                    {o.poste}
                  </Link>
                  <p className="text-xs text-gray-600">
                    Publiée par <strong>{o.entite}</strong> ({o.source ?? "?"}), le texte présente <strong>{o.entrepriseTexte}</strong> ·{" "}
                    <a href={`/offre/${o.slug}`} target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:underline">
                      voir la fiche
                    </a>
                  </p>
                </div>
                <AdminOffreActions url={o.url} masque={o.masque} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-gray-200 bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-2.5 font-medium">Poste</th>
              <th className="px-4 py-2.5 font-medium">Entreprise</th>
              <th className="px-4 py-2.5 font-medium">Ville</th>
              <th className="px-4 py-2.5 font-medium">Statut</th>
              <th className="px-4 py-2.5 font-medium">Ajoutée le</th>
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {offres.map((o) => (
              <tr key={o.url} className={o.masque ? "bg-gray-50 text-gray-400" : ""}>
                <td className="px-4 py-2.5">
                  <Link
                    prefetch={false}
                    href={`/admin/offres/modifier?url=${encodeURIComponent(o.url)}`}
                    className="font-medium text-gray-900 hover:text-indigo-700"
                  >
                    {o.poste}
                  </Link>
                  {o.manuel ? (
                    <span className="ml-2 rounded-full bg-fuchsia-50 px-1.5 py-0.5 text-[10px] font-semibold text-fuchsia-700">
                      manuelle
                    </span>
                  ) : null}
                </td>
                <td className="px-4 py-2.5">{o.entite || "—"}</td>
                <td className="px-4 py-2.5">{o.ville || "—"}</td>
                <td className="px-4 py-2.5">
                  {o.masque ? (
                    <span className="text-xs font-semibold text-gray-500">Masquée</span>
                  ) : (
                    <span className="text-xs font-semibold text-emerald-600">{o.fenetre}</span>
                  )}
                </td>
                <td className="px-4 py-2.5 text-xs text-gray-500">{formatDate(o.premiere_detection)}</td>
                <td className="px-4 py-2.5">
                  <AdminOffreActions url={o.url} masque={o.masque} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {offres.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-gray-500">Aucune offre en base.</p>
        ) : null}
      </div>
    </div>
  );
}
