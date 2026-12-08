"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Boutons « +30 jours » / « Retirer » d'un étudiant dans l'admin. */
export default function AdminPremiumActions({ etudiantId, email, actif }: { etudiantId: string; email: string; actif: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [erreur, setErreur] = useState("");

  async function agir(action: "accorder" | "retirer") {
    let note = "";
    if (action === "accorder") {
      const n = window.prompt(
        `${actif ? "Prolonger" : "Activer"} le Pack Premium de ${email} pour 30 jours ?\nNote (facultatif : moyen de paiement, référence…) :`,
        ""
      );
      if (n === null) return;
      note = n;
    } else if (!window.confirm(`Retirer immédiatement le Pack Premium de ${email} ?`)) return;
    setLoading(true);
    setErreur("");
    try {
      const res = await fetch("/api/admin/premium", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ etudiantId, action, note }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Échec");
      if (data.mail === false) window.alert("Pack activé, mais l'email de confirmation n'a pas pu partir : prévenez l'étudiant.");
      router.refresh();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Échec");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        <button
          type="button"
          disabled={loading}
          onClick={() => agir("accorder")}
          className="rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {actif ? "+30 jours" : "Activer 30 jours"}
        </button>
        {actif ? (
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
