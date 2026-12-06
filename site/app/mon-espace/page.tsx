import Link from "next/link";
import { exigerEtudiant } from "@/lib/session-page";
import { listerDocuments } from "@/lib/cv";
import StatutBadge from "@/components/espace/StatutBadge";
import { boutonPrincipal, boutonSecondaire } from "@/components/espace/ui";

function date(iso: string) {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

export default async function Page() {
  const e = await exigerEtudiant("/mon-espace");
  const docs = await listerDocuments(e.id);
  const bases = docs.filter((d) => d.type === "base");
  const adaptes = docs.filter((d) => d.type === "adapte");

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Bonjour{e.nom ? ` ${e.nom.split(" ")[0]}` : ""}</h1>
          <p className="mt-1 text-sm text-gray-600">
            Déposez votre CV une fois, puis adaptez-le à chaque offre de stage.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/mon-espace/nouveau-cv" className={boutonSecondaire}>
            Ajouter un CV
          </Link>
          {bases.length ? (
            <Link href="/mon-espace/adapter" className={boutonPrincipal}>
              Adapter mon CV à une offre
            </Link>
          ) : null}
        </div>
      </div>

      <section>
        <h2 className="text-lg font-bold text-gray-900">Mes CV de base</h2>
        {bases.length === 0 ? (
          <div className="mt-3 rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center">
            <p className="text-sm text-gray-600">Commencez par déposer votre CV (PDF ou texte).</p>
            <Link href="/mon-espace/nouveau-cv" className={`${boutonPrincipal} mt-4`}>
              Déposer mon CV
            </Link>
          </div>
        ) : (
          <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {bases.map((d) => (
              <li key={d.id}>
                <Link
                  href={`/mon-espace/cv/${d.id}`}
                  className="block rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition hover:border-indigo-200 hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-gray-900">{d.titre}</span>
                    <StatutBadge statut={d.statut} />
                  </div>
                  <span className="mt-1 block text-xs text-gray-500">Ajouté le {date(d.cree_le)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-lg font-bold text-gray-900">Mes CV adaptés</h2>
        {adaptes.length === 0 ? (
          <p className="mt-3 text-sm text-gray-600">
            Aucun pour l&apos;instant. Sur la page d&apos;une offre, cliquez sur « Adapter mon CV à cette offre », ou
            collez la description d&apos;une offre trouvée ailleurs.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            {adaptes.map((d) => (
              <li key={d.id}>
                <Link href={`/mon-espace/cv/${d.id}`} className="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-gray-50">
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-gray-900">{d.offre_titre || d.titre}</span>
                    <span className="block text-xs text-gray-500">
                      {d.offre_entreprise ? `${d.offre_entreprise} · ` : ""}
                      {date(d.cree_le)}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    {d.statut === "termine" && d.score != null ? (
                      <span className="text-xs font-semibold text-indigo-700">Adéquation {d.score} %</span>
                    ) : null}
                    <StatutBadge statut={d.statut} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
