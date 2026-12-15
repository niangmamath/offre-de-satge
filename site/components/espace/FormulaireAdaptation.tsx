"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import DomainesDropdown from "@/components/DomainesDropdown";
import { DOMAINES_NEWSLETTER } from "@/lib/newsletter-domaines";
import { FORMULES, QUOTA_GRATUIT_SEMAINE, type StatutPremium } from "@/lib/premium-config";
import { boutonPrincipal, boutonSecondaire, champ, envoyer, Erreur } from "./ui";

type Base = { id: string; titre: string };
type Preferences = { domaines: string[]; ville: string };
type Reco = {
  slug: string;
  poste: string;
  entite: string | null;
  ville: string | null;
  domaine: string | null;
  age_jours: number | null;
  score: number;
  correspondances: string[];
};
type Detail = { slug: string; poste: string; entite: string | null; ville: string | null; texte: string };

function anciennete(j: number | null): string {
  if (j === null) return "";
  if (j <= 0) return "Aujourd'hui";
  if (j === 1) return "Hier";
  return `Il y a ${j} j`;
}

export default function FormulaireAdaptation({
  bases,
  baseInitiale,
  offreInitiale,
  preferences,
  villes,
  statut,
}: {
  bases: Base[];
  baseInitiale?: string | null;
  offreInitiale: string | null;
  preferences: Preferences;
  villes: string[];
  statut: StatutPremium;
}) {
  const router = useRouter();
  const [baseId, setBaseId] = useState(baseInitiale ?? bases[0]?.id ?? "");
  const [mode, setMode] = useState<"site" | "coller">("site");

  // Offre du site : filtres, recherche, recommandations, sélection.
  const [domaines, setDomaines] = useState(preferences.domaines);
  const [ville, setVille] = useState(preferences.ville);
  const [recherche, setRecherche] = useState("");
  const [recos, setRecos] = useState<Reco[] | null>(null);
  const [chargementRecos, setChargementRecos] = useState(false);
  const [choisie, setChoisie] = useState<Detail | null>(null);
  const [chargementDetail, setChargementDetail] = useState(false);
  const [texteModifie, setTexteModifie] = useState("");

  // Offre collée.
  const [titre, setTitre] = useState("");
  const [entreprise, setEntreprise] = useState("");
  const [description, setDescription] = useState("");

  const [erreur, setErreur] = useState("");
  const [loading, setLoading] = useState(false);
  const [quotaEpuise, setQuotaEpuise] = useState(!statut.peutAdapter);
  const premierRendu = useRef(true);

  async function choisir(slug: string) {
    setErreur("");
    setChargementDetail(true);
    try {
      const res = await fetch(`/api/offres/detail?slug=${encodeURIComponent(slug)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Offre introuvable.");
      setChoisie(data as Detail);
      setTexteModifie((data as Detail).texte);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Impossible de charger l'offre.");
    } finally {
      setChargementDetail(false);
    }
  }

  // Offre passée dans l'URL (bouton « Adapter mon CV à cette offre »).
  useEffect(() => {
    if (offreInitiale) choisir(offreInitiale);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offreInitiale]);

  // Recommandations : recalculées quand le CV, les filtres ou la recherche changent.
  useEffect(() => {
    if (!baseId) return;
    const ctrl = new AbortController();
    const minuteur = setTimeout(async () => {
      setChargementRecos(true);
      const qs = new URLSearchParams({ baseId, domaines: domaines.join(","), ville, q: recherche });
      try {
        const res = await fetch(`/api/offres/recommandations?${qs}`, { signal: ctrl.signal });
        const data = await res.json();
        if (res.ok) setRecos(data.offres as Reco[]);
      } catch {
        /* requête annulée ou réseau : on garde la liste précédente */
      } finally {
        if (!ctrl.signal.aborted) setChargementRecos(false);
      }
    }, 300);
    return () => {
      clearTimeout(minuteur);
      ctrl.abort();
    };
  }, [baseId, domaines, ville, recherche]);

  // Préférences mémorisées dans le compte (pas au premier affichage).
  useEffect(() => {
    if (premierRendu.current) {
      premierRendu.current = false;
      return;
    }
    const minuteur = setTimeout(() => {
      envoyer("/api/compte/preferences", { domaines, ville }, "PUT");
    }, 600);
    return () => clearTimeout(minuteur);
  }, [domaines, ville]);

  if (bases.length === 0)
    return (
      <div className="text-center">
        <p className="text-sm text-gray-600">Vous devez d&apos;abord déposer un CV de base (ou attendre la fin de son analyse).</p>
        <Link href="/mon-espace/nouveau-cv" className={`${boutonPrincipal} mt-4`}>
          Déposer mon CV
        </Link>
      </div>
    );

  async function lancer(e: React.FormEvent) {
    e.preventDefault();
    setErreur("");
    let corps: Record<string, string>;
    if (mode === "site") {
      if (!choisie) return setErreur("Choisissez une offre dans la liste.");
      // Description retouchée : on l'envoie comme une offre collée.
      corps =
        texteModifie.trim() === choisie.texte.trim()
          ? { baseId, offreSlug: choisie.slug }
          : { baseId, titre: choisie.poste, entreprise: choisie.entite ?? "", description: texteModifie };
    } else {
      corps = { baseId, titre, entreprise, description };
    }
    setLoading(true);
    const r = await envoyer("/api/cv/adapter", corps);
    if (r.status === 402) {
      setQuotaEpuise(true);
      setLoading(false);
      return;
    }
    if (!r.ok || typeof r.data.id !== "string") {
      setErreur(typeof r.data.error === "string" ? r.data.error : "Le lancement a échoué, réessayez.");
      setLoading(false);
      return;
    }
    router.push(`/mon-espace/cv/${r.data.id}`);
  }

  return (
    <form onSubmit={lancer} className="flex flex-col gap-5">
      <label className="flex flex-col gap-1 text-sm text-gray-700">
        CV à adapter
        <select value={baseId} onChange={(e) => setBaseId(e.target.value)} className={champ}>
          {bases.map((b) => (
            <option key={b.id} value={b.id}>
              {b.titre}
            </option>
          ))}
        </select>
      </label>

      <div className="flex gap-1 rounded-xl bg-gray-100 p-1">
        {(["site", "coller"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium ${
              mode === m ? "bg-white text-indigo-700 shadow-sm" : "text-gray-600 hover:text-gray-900"
            }`}
          >
            {m === "site" ? "Une offre du site" : "Une offre trouvée ailleurs"}
          </button>
        ))}
      </div>

      {mode === "site" ? (
        choisie ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3 rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-sm">
              <div>
                <p className="font-semibold text-gray-900">{choisie.poste}</p>
                <p className="text-gray-600">{[choisie.entite, choisie.ville].filter(Boolean).join(" · ")}</p>
                <Link href={`/offre/${choisie.slug}`} target="_blank" className="text-xs text-indigo-600 hover:underline">
                  Voir l&apos;offre ↗
                </Link>
              </div>
              <button type="button" onClick={() => setChoisie(null)} className={boutonSecondaire}>
                Changer d&apos;offre
              </button>
            </div>
            <label className="flex flex-col gap-1 text-sm text-gray-700">
              Description de l&apos;offre <span className="text-xs text-gray-500">(chargée automatiquement, modifiable)</span>
              <textarea
                rows={10}
                minLength={100}
                maxLength={15000}
                value={texteModifie}
                onChange={(e) => setTexteModifie(e.target.value)}
                className={`${champ} resize-y`}
              />
            </label>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[auto_1fr]">
              <DomainesDropdown options={DOMAINES_NEWSLETTER} value={domaines} onChange={setDomaines} />
              <select
                value={ville}
                onChange={(e) => setVille(e.target.value)}
                aria-label="Ville"
                className="rounded-full border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              >
                <option value="">Toutes les villes</option>
                {villes.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Rechercher un poste ou une entreprise…"
              aria-label="Rechercher une offre"
              className={champ}
            />
            <p className="text-xs text-gray-500">
              {recherche
                ? "Résultats de votre recherche, les plus proches de votre CV en premier."
                : "Offres recommandées d'après les compétences et l'expérience de votre CV."}{" "}
              Domaines et ville sont mémorisés.
            </p>

            <div aria-busy={chargementRecos} className={`flex flex-col gap-2 ${chargementRecos ? "opacity-60" : ""}`}>
              {recos === null ? (
                <p className="py-6 text-center text-sm text-gray-500">Recherche des offres qui vous correspondent…</p>
              ) : recos.length === 0 ? (
                <p className="py-6 text-center text-sm text-gray-500">
                  Aucune offre ne correspond à ces filtres. Élargissez les domaines ou la ville.
                </p>
              ) : (
                recos.map((o) => (
                  <button
                    key={o.slug}
                    type="button"
                    disabled={chargementDetail}
                    onClick={() => choisir(o.slug)}
                    className="rounded-xl border border-gray-200 bg-white p-3 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40 disabled:opacity-60"
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-gray-900">{o.poste}</span>
                      <span className="shrink-0 text-xs text-gray-400">{anciennete(o.age_jours)}</span>
                    </span>
                    <span className="mt-0.5 block text-xs text-gray-500">
                      {[o.entite, o.ville, o.domaine].filter(Boolean).join(" · ")}
                    </span>
                    {o.correspondances.length ? (
                      <span className="mt-1.5 flex flex-wrap gap-1">
                        {o.correspondances.slice(0, 6).map((c) => (
                          <span key={c} className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                            {c}
                          </span>
                        ))}
                      </span>
                    ) : null}
                  </button>
                ))
              )}
            </div>
          </div>
        )
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm text-gray-700">
              Intitulé du poste
              <input required value={titre} onChange={(e) => setTitre(e.target.value)} maxLength={200} className={champ} />
            </label>
            <label className="flex flex-col gap-1 text-sm text-gray-700">
              Entreprise <span className="text-xs text-gray-500">(facultatif)</span>
              <input value={entreprise} onChange={(e) => setEntreprise(e.target.value)} maxLength={200} className={champ} />
            </label>
          </div>
          <label className="flex flex-col gap-1 text-sm text-gray-700">
            Description de l&apos;offre
            <textarea
              required
              rows={12}
              minLength={100}
              maxLength={15000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Collez la description complète : missions, profil recherché, compétences…"
              className={`${champ} resize-y`}
            />
          </label>
        </>
      )}

      <Erreur message={erreur} />
      {quotaEpuise ? (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-900">
          {statut.formule === "essentiel" ? (
            <>
              <p className="font-semibold">
                Vous avez utilisé les {FORMULES.essentiel.adaptations} adaptations de votre offre {FORMULES.essentiel.nom}{" "}
                et vos {QUOTA_GRATUIT_SEMAINE} adaptations gratuites de la semaine.
              </p>
              <p className="mt-1">
                Passez à l&apos;offre {FORMULES.illimite.nom} ({FORMULES.illimite.prix} MAD) : illimité dès maintenant, et vos
                jours restants sont conservés.
              </p>
            </>
          ) : (
            <>
              <p className="font-semibold">
                Vous avez utilisé vos {QUOTA_GRATUIT_SEMAINE} adaptations gratuites de la semaine (elles reviennent lundi).
              </p>
              <p className="mt-1">
                Pour continuer dès maintenant, avec une lettre de motivation pour chaque offre : {FORMULES.essentiel.nom}{" "}
                ({FORMULES.essentiel.prix} MAD, {FORMULES.essentiel.adaptations} CV) ou {FORMULES.illimite.nom} (
                {FORMULES.illimite.prix} MAD, illimité), pour 30 jours.
              </p>
            </>
          )}
          <Link href="/mon-espace/premium" className={`${boutonPrincipal} mt-3`}>
            Voir les offres
          </Link>
        </div>
      ) : (
        <>
          <button type="submit" disabled={loading || !baseId || (mode === "site" && !choisie)} className={boutonPrincipal}>
            {loading ? "Lancement…" : "Adapter mon CV"}
          </button>
          {statut.formule === "illimite" ? (
            <p className="text-xs font-medium text-emerald-700">Offre {FORMULES.illimite.nom} active : adaptations illimitées.</p>
          ) : statut.formule === "essentiel" && (statut.packRestantes ?? 0) > 0 ? (
            <p className="text-xs font-medium text-emerald-700">
              Offre {FORMULES.essentiel.nom} : {statut.packRestantes} adaptation{statut.packRestantes === 1 ? "" : "s"} restante
              {statut.packRestantes === 1 ? "" : "s"}.
            </p>
          ) : statut.formule === "essentiel" ? (
            <p className="text-xs text-gray-600">
              Adaptations {FORMULES.essentiel.nom} utilisées : il vous reste {statut.restantesSemaine} adaptation
              {statut.restantesSemaine === 1 ? "" : "s"} gratuite{statut.restantesSemaine === 1 ? "" : "s"} cette semaine ·{" "}
              <Link href="/mon-espace/premium" className="font-medium text-indigo-600 hover:underline">
                passer à l&apos;Illimité
              </Link>
            </p>
          ) : (
            <p className="text-xs text-gray-600">
              {statut.restantesSemaine} adaptation{statut.restantesSemaine === 1 ? "" : "s"} gratuite
              {statut.restantesSemaine === 1 ? "" : "s"} restante{statut.restantesSemaine === 1 ? "" : "s"} cette semaine ·{" "}
              <Link href="/mon-espace/premium" className="font-medium text-indigo-600 hover:underline">
                plus avec une offre Premium
              </Link>
            </p>
          )}
        </>
      )}
      <p className="text-xs text-gray-500">
        L&apos;IA réorganise et reformule votre CV pour cette offre, sans inventer d&apos;expérience ni de compétence.
        Vous pourrez tout modifier avant de télécharger le PDF.
      </p>
    </form>
  );
}
