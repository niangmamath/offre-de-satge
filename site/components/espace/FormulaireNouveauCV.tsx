"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { boutonPrincipal, champ, Erreur } from "./ui";

const PDF_MAX = 4 * 1024 * 1024;

export default function FormulaireNouveauCV() {
  const router = useRouter();
  const [mode, setMode] = useState<"pdf" | "texte">("pdf");
  const [titre, setTitre] = useState("Mon CV");
  const [fichier, setFichier] = useState<File | null>(null);
  const [texte, setTexte] = useState("");
  const [erreur, setErreur] = useState("");
  const [loading, setLoading] = useState(false);

  async function envoyerCV(e: React.FormEvent) {
    e.preventDefault();
    setErreur("");
    if (mode === "pdf") {
      if (!fichier) return setErreur("Choisissez un fichier PDF.");
      if (fichier.size > PDF_MAX) return setErreur("PDF trop volumineux (4 Mo maximum).");
    } else if (texte.trim().length < 150) {
      return setErreur("Collez le texte complet de votre CV (au moins 150 caractères).");
    }
    const form = new FormData();
    form.set("titre", titre);
    if (mode === "pdf" && fichier) form.set("fichier", fichier);
    else form.set("texte", texte);
    setLoading(true);
    try {
      const res = await fetch("/api/cv/base", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!res.ok || !data.id) {
        setErreur(data.error || "L'envoi a échoué, réessayez.");
        setLoading(false);
        return;
      }
      router.push(`/mon-espace/cv/${data.id}`);
    } catch {
      setErreur("Connexion impossible, vérifiez votre réseau.");
      setLoading(false);
    }
  }

  const onglet = (m: "pdf" | "texte", libelle: string) => (
    <button
      type="button"
      onClick={() => setMode(m)}
      aria-pressed={mode === m}
      className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium ${
        mode === m ? "bg-white text-indigo-700 shadow-sm" : "text-gray-600 hover:text-gray-900"
      }`}
    >
      {libelle}
    </button>
  );

  return (
    <form onSubmit={envoyerCV} className="flex flex-col gap-5">
      <label className="flex flex-col gap-1 text-sm text-gray-700">
        Nom de ce CV
        <input value={titre} onChange={(e) => setTitre(e.target.value)} maxLength={200} className={champ} />
        <span className="text-xs text-gray-500">Par exemple « CV informatique » ou « CV finance ».</span>
      </label>

      <div className="flex gap-1 rounded-xl bg-gray-100 p-1">
        {onglet("pdf", "Déposer un PDF")}
        {onglet("texte", "Coller le texte")}
      </div>

      {mode === "pdf" ? (
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-gray-300 p-8 text-center hover:border-indigo-300">
          <span className="text-sm font-medium text-gray-800">
            {fichier ? fichier.name : "Cliquez pour choisir votre CV au format PDF"}
          </span>
          <span className="text-xs text-gray-500">4 Mo maximum</span>
          <input
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            onChange={(e) => setFichier(e.target.files?.[0] ?? null)}
          />
        </label>
      ) : (
        <label className="flex flex-col gap-1 text-sm text-gray-700">
          Texte de votre CV
          <textarea
            rows={14}
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
            maxLength={20000}
            placeholder="Collez ici tout le contenu de votre CV : formation, expériences, compétences…"
            className={`${champ} resize-y`}
          />
        </label>
      )}

      <Erreur message={erreur} />
      <button type="submit" disabled={loading} className={boutonPrincipal}>
        {loading ? "Envoi…" : "Analyser mon CV"}
      </button>
      <p className="text-xs text-gray-500">
        L&apos;IA lit votre CV et le met en forme, sans rien ajouter. Vous pourrez corriger le résultat.
      </p>
    </form>
  );
}
