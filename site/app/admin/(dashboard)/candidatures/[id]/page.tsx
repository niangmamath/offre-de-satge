import Link from "next/link";
import { notFound } from "next/navigation";
import { commandeAdmin, referenceCommande } from "@/lib/candidatures";
import { lireContenuAdmin } from "@/lib/cv";
import { normaliserCV } from "@/lib/cv-types";
import { offresPourRecommandation } from "@/lib/recommandations";
import { profilDepuisCV, recommander } from "@/lib/reco-score";
import { ActionsCommande, BoutonPostule, BoutonRetirer, FormulaireCandidatureExterne } from "@/components/AdminCommandeActions";

export const dynamic = "force-dynamic";

const date = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { dateStyle: "medium", timeZone: "Africa/Casablanca" });

export default async function AdminCommandePage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const c = await commandeAdmin(id);
  if (!c) notFound();

  const base = c.base_id ? await lireContenuAdmin(c.base_id) : null;
  const cv = base ? normaliserCV(base.contenu) : null;
  const dejaEnvoyees = new Set(c.candidatures.map((x) => x.offre_slug).filter(Boolean));
  // Offres suggérées : domaines de la commande, classées selon son CV. La
  // ville est en texte libre (plusieurs possibles) : affichée, pas filtrée.
  const suggestions =
    c.statut === "en_cours"
      ? recommander(await offresPourRecommandation(), cv ? profilDepuisCV(cv) : null, {
          domaines: c.domaines,
          ville: "",
          recherche: "",
        }, 60)
          .filter((o) => !dejaEnvoyees.has(o.slug))
          .slice(0, 25)
      : [];

  return (
    <div className="flex flex-col gap-5">
      <Link href="/admin/candidatures" className="text-sm text-indigo-600 hover:underline">
        ← Toutes les commandes
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">
            {referenceCommande(c.id)} — {c.envoyees}/{c.quantite} candidatures envoyées
          </h1>
          <p className="text-sm text-gray-600">Commandée le {date(c.cree_le)}</p>
        </div>
        <ActionsCommande commandeId={c.id} statut={c.statut} />
      </div>

      <section className="grid grid-cols-1 gap-4 rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-sm sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase text-gray-500">Étudiant</p>
          <p className="font-medium text-gray-900">{cv?.identite.nom || c.nom || "—"}</p>
          <p>
            <a href={`mailto:${c.email}`} className="text-indigo-600 hover:underline">
              {c.email}
            </a>
          </p>
          <p>Téléphone : {c.telephone || cv?.identite.telephone || "—"}</p>
          {cv?.identite.titre ? <p className="text-gray-600">{cv.identite.titre}</p> : null}
          {c.base_id && cv ? (
            <a href={`/api/admin/cv/${c.base_id}/pdf`} className="mt-2 inline-block font-semibold text-indigo-600 hover:underline">
              Télécharger son CV (PDF)
            </a>
          ) : (
            <p className="mt-2 text-red-700">CV supprimé par l&apos;étudiant.</p>
          )}
        </div>
        <div>
          <p className="text-xs font-semibold uppercase text-gray-500">Critères</p>
          <p>Domaines : {c.domaines.join(", ") || "tous"}</p>
          <p>Villes : {c.villes || "toutes"}</p>
          {c.notes ? <p className="mt-1 whitespace-pre-line text-gray-700">« {c.notes} »</p> : null}
          {cv?.competences.length ? <p className="mt-1 text-gray-600">Compétences : {cv.competences.join(", ")}</p> : null}
        </div>
      </section>

      {c.statut === "en_cours" ? (
        <>
          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Offres suggérées (selon son CV)</h2>
            {suggestions.length === 0 ? (
              <p className="text-sm text-gray-500">Aucune offre active dans ces domaines : ajoutez une offre trouvée ailleurs ci-dessous.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {suggestions.map((o) => (
                  <li key={o.slug} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-3 text-sm">
                    <span>
                      <Link href={`/offre/${o.slug}`} target="_blank" className="font-medium text-gray-900 hover:text-indigo-700">
                        {o.poste} ↗
                      </Link>
                      <span className="block text-xs text-gray-500">
                        {[o.entite, o.ville, o.domaine].filter(Boolean).join(" · ")}
                        {o.correspondances.length ? ` · ${o.correspondances.slice(0, 5).join(", ")}` : ""}
                      </span>
                    </span>
                    <BoutonPostule commandeId={c.id} offreSlug={o.slug} />
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-semibold text-gray-900">Offre trouvée ailleurs</h2>
            <FormulaireCandidatureExterne commandeId={c.id} />
          </section>
        </>
      ) : null}

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Candidatures envoyées ({c.candidatures.length})</h2>
        {c.candidatures.length === 0 ? (
          <p className="text-sm text-gray-500">Aucune pour l&apos;instant.</p>
        ) : (
          <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white text-sm">
            {c.candidatures.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span>
                  <span className="font-medium text-gray-900">{x.poste}</span>
                  {x.entreprise ? <span className="text-gray-500"> · {x.entreprise}</span> : null}
                  {x.note ? <span className="block text-xs text-gray-500">{x.note}</span> : null}
                </span>
                <span className="flex items-center gap-3 text-xs text-gray-400">
                  {date(x.envoyee_le)}
                  {c.statut === "en_cours" ? <BoutonRetirer commandeId={c.id} candidatureId={x.id} /> : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
