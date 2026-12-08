"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DUREE_JOURS, FORMULES, type Formule } from "@/lib/premium-config";

/** Boutons « Essentiel » / « Illimité » / « Retirer » d'un étudiant dans l'admin. */
export default function AdminPremiumActions({
  etudiantId,
  email,
  formule,
}: {
  etudiantId: string;
  email: string;
  /** Formule active, ou null. */
  formule: Formule | null;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [erreur, setErreur] = useState("");

  function question(f: Formule): string {
    const o = FORMULES[f];
    const titre = `${o.nom} (${o.prix} MAD) pour ${email}`;
    if (formule === f)
      return `Renouveler ${titre} ?\n+${DUREE_JOURS} jours après la fin actuelle${f === "essentiel" ? `, +${o.adaptations} adaptations (les restantes sont conservées)` : ""}.`;
    if (formule === "essentiel" && f === "illimite")
      return `Passer en ${titre} ?\nIllimité jusqu'à la fin actuelle, puis ${DUREE_JOURS} jours de plus.`;
    if (formule === "illimite" && f === "essentiel")
      return `Attention : ${email} a un Illimité en cours. Le remplacer par ${titre} ?\nL'Essentiel démarre aujourd'hui pour ${DUREE_JOURS} jours (les jours d'Illimité restants sont perdus).`;
    return `Activer ${titre} ?\n${DUREE_JOURS} jours à partir d'aujourd'hui${f === "essentiel" ? `, ${o.adaptations} adaptations` : ", adaptations illimitées"}.`;
  }

  async function agir(action: "accorder" | "retirer", f?: Formule) {
    let note = "";
    if (action === "accorder" && f) {
      const n = window.prompt(`${question(f)}\n\nNote (facultatif : moyen de paiement, référence…) :`, "");
      if (n === null) return;
      note = n;
    } else if (!window.confirm(`Retirer immédiatement l'abonnement de ${email} ?`)) return;
    setLoading(true);
    setErreur("");
    try {
      const res = await fetch("/api/admin/premium", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ etudiantId, action, formule: f, note }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Échec");
      if (data.mail === false) window.alert("Abonnement activé, mais l'email de confirmation n'a pas pu partir : prévenez l'étudiant.");
      router.refresh();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Échec");
    } finally {
      setLoading(false);
    }
  }

  const libelle = (f: Formule) => `${formule === f ? "Renouveler" : formule ? "Passer en" : "Activer"} ${FORMULES[f].nom} · ${FORMULES[f].prix} MAD`;

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          disabled={loading}
          onClick={() => agir("accorder", "essentiel")}
          className="rounded-full bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {libelle("essentiel")}
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={() => agir("accorder", "illimite")}
          className="rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {libelle("illimite")}
        </button>
        {formule ? (
          <button
            type="button"
            disabled={loading}
            onClick={() => agir("retirer")}
            className="rounded-full border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
          >
            Retirer
          </button>
        ) : null}
      </div>
      {erreur ? <p className="text-xs text-red-700">{erreur}</p> : null}
    </div>
  );
}
