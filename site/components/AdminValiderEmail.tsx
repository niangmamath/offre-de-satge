"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

// Fiche admin : valide à la main l'email d'un étudiant qui n'a pas reçu son code.
export default function AdminValiderEmail({ etudiantId, email }: { etudiantId: string; email: string }) {
  const router = useRouter();
  const [etat, setEtat] = useState<"" | "envoi" | "erreur">("");
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={etat === "envoi"}
        onClick={async () => {
          if (!window.confirm(`Valider l'email ${email} sans code ? L'étudiant pourra se connecter avec son mot de passe.`)) return;
          setEtat("envoi");
          const r = await fetch(`/api/admin/utilisateurs/${etudiantId}/valider`, { method: "POST" }).catch(() => null);
          if (r?.ok) {
            setEtat("");
            router.refresh();
          } else setEtat("erreur");
        }}
        className="rounded-md bg-amber-500 px-2 py-0.5 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
      >
        {etat === "envoi" ? "Validation…" : "Valider l'email"}
      </button>
      {etat === "erreur" ? <span className="text-xs text-red-600">Échec</span> : null}
    </span>
  );
}
