"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Reco = {
  slug: string;
  poste: string;
  entite: string | null;
  ville: string | null;
  correspondances: string[];
};

// Affiché en haut d'un CV de base importé : l'étape suivante (adapter le CV)
// doit être évidente, avec quelques offres recommandées d'après ce CV.
export default function EtapeSuivante({ baseId }: { baseId: string }) {
  const [recos, setRecos] = useState<Reco[] | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/offres/recommandations?${new URLSearchParams({ baseId })}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : { offres: [] }))
      .then((d) => setRecos(((d.offres ?? []) as Reco[]).slice(0, 3)))
      .catch(() => {
        if (!ctrl.signal.aborted) setRecos([]);
      });
    return () => ctrl.abort();
  }, [baseId]);

  const lien = (slug?: string) =>
    `/mon-espace/adapter?${new URLSearchParams(slug ? { base: baseId, offre: slug } : { base: baseId })}`;

  return (
    <section className="rounded-2xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50 to-white p-5 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Étape suivante</p>
      <h2 className="mt-1 text-lg font-bold text-gray-900">Votre CV est prêt : adaptez-le à une offre</h2>
      <p className="mt-1 text-sm text-gray-700">
        En une minute, l&apos;IA reformule votre CV avec les mots-clés de l&apos;offre, sans rien inventer et en gardant
        votre structure. Vous obtenez aussi un score d&apos;adéquation et une lettre de motivation.
      </p>

      <Link
        href={lien()}
        className="mt-4 inline-flex items-center justify-center rounded-lg bg-indigo-600 px-5 py-3 text-base font-semibold text-white shadow hover:bg-indigo-700"
      >
        Adapter ce CV à une offre →
      </Link>

      {recos === null ? (
        <p className="mt-4 text-sm text-gray-500">Recherche des offres qui correspondent à votre CV…</p>
      ) : recos.length ? (
        <div className="mt-5">
          <p className="text-sm font-semibold text-gray-900">Offres qui correspondent à votre CV</p>
          <ul className="mt-2 flex flex-col gap-2">
            {recos.map((o) => (
              <li
                key={o.slug}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white p-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900">{o.poste}</p>
                  <p className="text-xs text-gray-500">{[o.entite, o.ville].filter(Boolean).join(" · ")}</p>
                  {o.correspondances.length ? (
                    <p className="mt-1 text-xs text-emerald-700">En commun : {o.correspondances.slice(0, 4).join(", ")}</p>
                  ) : null}
                </div>
                <Link
                  href={lien(o.slug)}
                  className="shrink-0 rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
                >
                  Adapter pour cette offre
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="mt-4 text-xs text-gray-500">
        Une erreur de lecture dans votre CV ? Corrigez-la plus bas et cliquez sur « Enregistrer » avant d&apos;adapter.
      </p>
    </section>
  );
}
