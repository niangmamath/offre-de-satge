"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

async function appeler(corps: Record<string, unknown>) {
  const res = await fetch("/api/admin/candidatures", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corps),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Échec");
  return data as { mail?: boolean; terminee?: boolean };
}

function useAction() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [erreur, setErreur] = useState("");
  async function lancer(corps: Record<string, unknown>, confirmation?: string) {
    if (confirmation && !window.confirm(confirmation)) return false;
    setLoading(true);
    setErreur("");
    try {
      const d = await appeler(corps);
      if (d.mail === false) window.alert("Fait, mais l'email à l'étudiant n'a pas pu partir : prévenez-le vous-même.");
      if (d.terminee) window.alert("Commande terminée : l'étudiant a été prévenu par email.");
      router.refresh();
      return true;
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Échec");
      return false;
    } finally {
      setLoading(false);
    }
  }
  return { loading, erreur, lancer };
}

/** Démarrer (paiement reçu) / annuler une commande. */
export function ActionsCommande({ commandeId, statut }: { commandeId: string; statut: string }) {
  const { loading, erreur, lancer } = useAction();
  if (statut !== "demandee") return null;
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        <button
          type="button"
          disabled={loading}
          onClick={() => lancer({ commandeId, action: "demarrer" }, "Paiement reçu ? La commande démarre et l'étudiant est prévenu.")}
          className="rounded-full bg-emerald-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          Paiement reçu → démarrer
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={() => lancer({ commandeId, action: "annuler" }, "Annuler cette commande ?")}
          className="rounded-full border border-gray-300 px-4 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
        >
          Annuler
        </button>
      </div>
      {erreur ? <p className="text-xs text-red-700">{erreur}</p> : null}
    </div>
  );
}

/** « Postulé » sur une offre du site suggérée. */
export function BoutonPostule({ commandeId, offreSlug }: { commandeId: string; offreSlug: string }) {
  const { loading, erreur, lancer } = useAction();
  return (
    <span className="flex flex-col items-end">
      <button
        type="button"
        disabled={loading}
        onClick={() => lancer({ commandeId, action: "candidature", offreSlug })}
        className="rounded-full bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
      >
        {loading ? "…" : "Marquer postulé"}
      </button>
      {erreur ? <span className="text-xs text-red-700">{erreur}</span> : null}
    </span>
  );
}

export function BoutonRetirer({ commandeId, candidatureId }: { commandeId: string; candidatureId: string }) {
  const { loading, lancer } = useAction();
  return (
    <button
      type="button"
      disabled={loading}
      onClick={() => lancer({ commandeId, action: "supprimer", candidatureId }, "Retirer cette candidature de la liste ?")}
      className="text-xs text-red-600 hover:underline disabled:opacity-60"
    >
      retirer
    </button>
  );
}

/** Candidature sur une offre trouvée ailleurs (LinkedIn, site d'entreprise…). */
export function FormulaireCandidatureExterne({ commandeId }: { commandeId: string }) {
  const { loading, erreur, lancer } = useAction();
  const [poste, setPoste] = useState("");
  const [entreprise, setEntreprise] = useState("");
  const [lien, setLien] = useState("");
  const [note, setNote] = useState("");
  const champ = "rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-indigo-500";
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (await lancer({ commandeId, action: "candidature", poste, entreprise, lien, note })) {
          setPoste("");
          setEntreprise("");
          setLien("");
          setNote("");
        }
      }}
      className="grid grid-cols-1 gap-2 sm:grid-cols-2"
    >
      <input required value={poste} onChange={(e) => setPoste(e.target.value)} placeholder="Intitulé du poste" className={champ} />
      <input value={entreprise} onChange={(e) => setEntreprise(e.target.value)} placeholder="Entreprise" className={champ} />
      <input value={lien} onChange={(e) => setLien(e.target.value)} placeholder="Lien de l'offre (https://…)" className={champ} />
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note visible par l'étudiant (facultatif)" className={champ} />
      <div className="flex items-center gap-3 sm:col-span-2">
        <button type="submit" disabled={loading} className="rounded-full bg-indigo-600 px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
          Ajouter la candidature
        </button>
        {erreur ? <span className="text-xs text-red-700">{erreur}</span> : null}
      </div>
    </form>
  );
}
