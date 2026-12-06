"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { boutonPrincipal, champ, envoyer, Erreur } from "./ui";

export function ChangerMotDePasse() {
  const [actuel, setActuel] = useState("");
  const [nouveau, setNouveau] = useState("");
  const [erreur, setErreur] = useState("");
  const [ok, setOk] = useState(false);
  const [loading, setLoading] = useState(false);

  async function valider(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErreur("");
    setOk(false);
    const r = await envoyer("/api/compte/mot-de-passe", { actuel, nouveau });
    setLoading(false);
    if (!r.ok) return setErreur(typeof r.data.error === "string" ? r.data.error : "Échec du changement.");
    setOk(true);
    setActuel("");
    setNouveau("");
  }

  return (
    <form onSubmit={valider} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm text-gray-700">
        Mot de passe actuel
        <input type="password" required value={actuel} onChange={(e) => setActuel(e.target.value)} autoComplete="current-password" className={champ} />
      </label>
      <label className="flex flex-col gap-1 text-sm text-gray-700">
        Nouveau mot de passe (8 caractères minimum)
        <input type="password" required minLength={8} value={nouveau} onChange={(e) => setNouveau(e.target.value)} autoComplete="new-password" className={champ} />
      </label>
      <Erreur message={erreur} />
      {ok ? <p className="text-sm text-emerald-700">Mot de passe modifié.</p> : null}
      <button type="submit" disabled={loading} className={`${boutonPrincipal} self-start`}>
        {loading ? "Enregistrement…" : "Changer le mot de passe"}
      </button>
    </form>
  );
}

export function SupprimerCompte() {
  const router = useRouter();
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState("");
  const [loading, setLoading] = useState(false);

  async function supprimer(e: React.FormEvent) {
    e.preventDefault();
    if (!window.confirm("Supprimer définitivement votre compte et tous vos CV ? Cette action est irréversible.")) return;
    setLoading(true);
    setErreur("");
    const r = await envoyer("/api/compte/supprimer", { motDePasse });
    setLoading(false);
    if (!r.ok) return setErreur(typeof r.data.error === "string" ? r.data.error : "Échec de la suppression.");
    router.push("/");
    router.refresh();
  }

  return (
    <form onSubmit={supprimer} className="flex flex-col gap-3">
      <p className="text-sm text-gray-600">
        Votre compte, vos CV de base et vos CV adaptés seront supprimés immédiatement et définitivement.
      </p>
      <label className="flex flex-col gap-1 text-sm text-gray-700">
        Confirmez avec votre mot de passe
        <input type="password" required value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} autoComplete="current-password" className={champ} />
      </label>
      <Erreur message={erreur} />
      <button
        type="submit"
        disabled={loading}
        className="self-start rounded-full bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
      >
        {loading ? "Suppression…" : "Supprimer mon compte"}
      </button>
    </form>
  );
}
