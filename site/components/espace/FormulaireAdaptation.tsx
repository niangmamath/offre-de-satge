"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { boutonPrincipal, champ, envoyer, Erreur } from "./ui";

type Base = { id: string; titre: string };
type OffreSite = { slug: string; poste: string; entite: string | null; ville: string | null } | null;

export default function FormulaireAdaptation({ bases, offre }: { bases: Base[]; offre: OffreSite }) {
  const router = useRouter();
  const [baseId, setBaseId] = useState(bases[0]?.id ?? "");
  const [mode, setMode] = useState<"site" | "coller">(offre ? "site" : "coller");
  const [titre, setTitre] = useState("");
  const [entreprise, setEntreprise] = useState("");
  const [description, setDescription] = useState("");
  const [erreur, setErreur] = useState("");
  const [loading, setLoading] = useState(false);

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
    const corps =
      mode === "site" && offre
        ? { baseId, offreSlug: offre.slug }
        : { baseId, titre, entreprise, description };
    setLoading(true);
    const r = await envoyer("/api/cv/adapter", corps);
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

      {offre ? (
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
              {m === "site" ? "Cette offre du site" : "Une autre offre"}
            </button>
          ))}
        </div>
      ) : null}

      {mode === "site" && offre ? (
        <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-sm">
          <p className="font-semibold text-gray-900">{offre.poste}</p>
          <p className="text-gray-600">{[offre.entite, offre.ville].filter(Boolean).join(" · ")}</p>
        </div>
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
      <button type="submit" disabled={loading || !baseId} className={boutonPrincipal}>
        {loading ? "Lancement…" : "Adapter mon CV"}
      </button>
      <p className="text-xs text-gray-500">
        L&apos;IA réorganise et reformule votre CV pour cette offre, sans inventer d&apos;expérience ni de compétence.
        Vous pourrez tout modifier avant de télécharger le PDF.
      </p>
    </form>
  );
}
