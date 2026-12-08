"use client";

import Link from "next/link";
import { useState } from "react";
import { lettreEnTexte, normaliserLettre, type Lettre } from "@/lib/lettre-types";
import { FORMULES } from "@/lib/premium-config";
import { boutonPrincipal, boutonSecondaire, champ, envoyer, Erreur } from "./ui";

/** Lettre de motivation d'un CV adapté : génération (Pack Premium), édition, PDF. */
export default function PanneauLettre({
  docId,
  premium,
  initiale,
  nom,
}: {
  docId: string;
  premium: boolean;
  initiale: Lettre | null;
  nom: string;
}) {
  const [lettre, setLettre] = useState<Lettre | null>(initiale ? normaliserLettre(initiale) : null);
  const [generation, setGeneration] = useState(false);
  const [modifiee, setModifiee] = useState(false);
  const [enregistrement, setEnregistrement] = useState(false);
  const [erreur, setErreur] = useState("");
  const [message, setMessage] = useState("");

  async function generer() {
    if (lettre && !window.confirm("Remplacer la lettre actuelle par une nouvelle version ?")) return;
    setErreur("");
    setMessage("");
    setGeneration(true);
    const r = await envoyer(`/api/cv/${docId}/lettre`, {});
    setGeneration(false);
    if (!r.ok) {
      setErreur(typeof r.data.error === "string" ? r.data.error : "La génération a échoué, réessayez.");
      return;
    }
    setLettre(normaliserLettre(r.data.lettre));
    setModifiee(false);
  }

  async function enregistrer() {
    if (!lettre) return;
    setEnregistrement(true);
    const r = await envoyer(`/api/cv/${docId}/lettre`, { lettre }, "PUT");
    setEnregistrement(false);
    if (r.ok) {
      setModifiee(false);
      setMessage("Lettre enregistrée.");
    } else setErreur("L'enregistrement a échoué.");
  }

  async function telecharger() {
    if (modifiee) await enregistrer();
    window.location.href = `/api/cv/${docId}/lettre/pdf`;
  }

  async function copier() {
    if (!lettre) return;
    await navigator.clipboard.writeText(lettreEnTexte(lettre, nom));
    setMessage("Lettre copiée.");
  }

  const changer = (l: Lettre) => {
    setLettre(l);
    setModifiee(true);
    setMessage("");
  };

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-gray-900">Lettre de motivation</h2>
        {premium ? (
          <button type="button" onClick={generer} disabled={generation} className={lettre ? boutonSecondaire : boutonPrincipal}>
            {generation ? "Rédaction en cours…" : lettre ? "Régénérer" : "Générer ma lettre"}
          </button>
        ) : null}
      </div>

      {!premium ? (
        <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-900">
          <p>
            Obtenez une lettre de motivation rédigée pour cette offre à partir de votre parcours réel, modifiable et en PDF.
          </p>
          <Link href="/mon-espace/premium" className={`${boutonPrincipal} mt-3`}>
            Inclus dans les offres Premium, dès {FORMULES.essentiel.prix} MAD
          </Link>
        </div>
      ) : !lettre ? (
        <p className="mt-2 text-sm text-gray-600">
          L&apos;IA rédige une lettre pour cette offre à partir de votre CV adapté, sans inventer d&apos;expérience. Comptez
          quelques secondes.
        </p>
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          {lettre.alertes.length ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">
              <p className="font-semibold">À vérifier avant d&apos;envoyer</p>
              <ul className="mt-1 list-disc pl-5">
                {lettre.alertes.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {lettre.corrections.length ? (
            <details className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
              <summary className="cursor-pointer font-medium">
                Vérification automatique : {lettre.corrections.length} affirmation
                {lettre.corrections.length > 1 ? "s" : ""} non présente{lettre.corrections.length > 1 ? "s" : ""} dans votre CV
                retirée{lettre.corrections.length > 1 ? "s" : ""}
              </summary>
              <ul className="mt-2 list-disc pl-5 text-xs text-gray-600">
                {lettre.corrections.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </details>
          ) : null}
          <label className="flex flex-col gap-1 text-sm text-gray-700">
            Objet
            <input value={lettre.objet} onChange={(e) => changer({ ...lettre, objet: e.target.value })} className={champ} />
          </label>
          <label className="flex flex-col gap-1 text-sm text-gray-700">
            Formule d&apos;appel
            <input value={lettre.salutation} onChange={(e) => changer({ ...lettre, salutation: e.target.value })} className={champ} />
          </label>
          {lettre.paragraphes.map((p, i) => (
            <label key={i} className="flex flex-col gap-1 text-sm text-gray-700">
              Paragraphe {i + 1}
              <textarea
                rows={5}
                value={p}
                onChange={(e) => {
                  const paragraphes = [...lettre.paragraphes];
                  paragraphes[i] = e.target.value;
                  changer({ ...lettre, paragraphes });
                }}
                className={`${champ} resize-y`}
              />
            </label>
          ))}
          <label className="flex flex-col gap-1 text-sm text-gray-700">
            Formule de politesse
            <textarea
              rows={2}
              value={lettre.formule}
              onChange={(e) => changer({ ...lettre, formule: e.target.value })}
              className={`${champ} resize-y`}
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={enregistrer} disabled={!modifiee || enregistrement} className={boutonPrincipal}>
              {enregistrement ? "Enregistrement…" : modifiee ? "Enregistrer" : "Enregistrée"}
            </button>
            <button type="button" onClick={telecharger} className={boutonSecondaire}>
              Télécharger le PDF
            </button>
            <button type="button" onClick={copier} className={boutonSecondaire}>
              Copier le texte
            </button>
          </div>
        </div>
      )}
      {message ? <p className="mt-2 text-sm text-emerald-700">{message}</p> : null}
      <div className="mt-2">
        <Erreur message={erreur} />
      </div>
    </section>
  );
}
