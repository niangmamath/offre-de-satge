"use client";

import { useState } from "react";

// Formulaire « Écrire à cet étudiant » (fiche admin) : envoi via Resend au nom
// de Stages au Maroc, réponses vers l'adresse de contact.
export default function AdminMailEtudiant({ etudiantId, email, desinscrit }: { etudiantId: string; email: string; desinscrit: boolean }) {
  const [sujet, setSujet] = useState("");
  const [message, setMessage] = useState("");
  const [etat, setEtat] = useState<{ ok: boolean; texte: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);

  if (desinscrit) {
    return <p className="text-sm text-gray-500">Cet étudiant s&apos;est désinscrit des emails : pas d&apos;envoi possible.</p>;
  }

  async function envoyer() {
    if (!sujet.trim() || !message.trim()) return setEtat({ ok: false, texte: "Objet et message requis." });
    if (!window.confirm(`Envoyer ce message à ${email} ?`)) return;
    setEnvoi(true);
    setEtat(null);
    try {
      const r = await fetch(`/api/admin/utilisateurs/${etudiantId}/mail`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sujet, message }),
      });
      const d = (await r.json().catch(() => ({}))) as { error?: string };
      if (r.ok) {
        setEtat({ ok: true, texte: `Envoyé à ${email}.` });
        setSujet("");
        setMessage("");
      } else setEtat({ ok: false, texte: d.error ?? "Échec de l'envoi." });
    } catch {
      setEtat({ ok: false, texte: "Réseau indisponible." });
    } finally {
      setEnvoi(false);
    }
  }

  const champ =
    "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500";
  return (
    <div className="flex flex-col gap-2">
      <input value={sujet} onChange={(e) => setSujet(e.target.value)} placeholder="Objet" className={champ} maxLength={200} />
      <textarea
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        rows={10}
        placeholder="Message (texte simple : une ligne vide entre les paragraphes, les liens deviennent cliquables)"
        className={`${champ} resize-y`}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={envoyer}
          disabled={envoi}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {envoi ? "Envoi…" : "Envoyer"}
        </button>
        <span className="text-xs text-gray-500">
          Expéditeur : « Stages au Maroc » (Resend si configuré, sinon le SMTP du site) · un lien de désinscription est ajouté automatiquement.
        </span>
      </div>
      {etat ? <p className={`text-sm ${etat.ok ? "text-emerald-700" : "text-red-600"}`}>{etat.texte}</p> : null}
    </div>
  );
}
