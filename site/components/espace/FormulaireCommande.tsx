"use client";

import { useState } from "react";
import DomainesDropdown from "@/components/DomainesDropdown";
import { DOMAINES_NEWSLETTER } from "@/lib/newsletter-domaines";
import { SERVICE_CANDIDATURES, SERVICE_PRIX_MAD } from "@/lib/premium-config";
import { boutonPrincipal, champ, envoyer, Erreur } from "./ui";

type Base = { id: string; titre: string };

export default function FormulaireCommande({
  bases,
  domainesInitiaux,
  villeInitiale,
}: {
  bases: Base[];
  domainesInitiaux: string[];
  villeInitiale: string;
}) {
  const [baseId, setBaseId] = useState(bases[0]?.id ?? "");
  const [domaines, setDomaines] = useState<string[]>(domainesInitiaux);
  const [villes, setVilles] = useState(villeInitiale);
  const [telephone, setTelephone] = useState("");
  const [notes, setNotes] = useState("");
  const [autorisation, setAutorisation] = useState(false);
  const [erreur, setErreur] = useState("");
  const [loading, setLoading] = useState(false);

  async function commander(e: React.FormEvent) {
    e.preventDefault();
    setErreur("");
    if (!domaines.length) return setErreur("Choisissez au moins un domaine.");
    setLoading(true);
    const r = await envoyer("/api/candidatures", { baseId, domaines, villes, telephone, notes, autorisation });
    if (!r.ok || typeof r.data.id !== "string") {
      setErreur(typeof r.data.error === "string" ? r.data.error : "La commande a échoué, réessayez.");
      setLoading(false);
      return;
    }
    // Commande enregistrée : on ouvre WhatsApp pour le paiement.
    window.location.href = `/api/whatsapp?sujet=candidatures&commande=${r.data.id}`;
  }

  return (
    <form onSubmit={commander} className="flex flex-col gap-4">
      <h3 className="text-sm font-semibold text-gray-900">Commander</h3>
      <label className="flex flex-col gap-1 text-sm text-gray-700">
        CV à utiliser
        <select value={baseId} onChange={(e) => setBaseId(e.target.value)} className={champ}>
          {bases.map((b) => (
            <option key={b.id} value={b.id}>
              {b.titre}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-col gap-1 text-sm text-gray-700">
        Domaines visés
        <DomainesDropdown options={DOMAINES_NEWSLETTER} value={domaines} onChange={setDomaines} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm text-gray-700">
          Villes <span className="text-xs text-gray-500">(facultatif)</span>
          <input value={villes} onChange={(e) => setVilles(e.target.value)} maxLength={200} placeholder="Casablanca, Rabat…" className={champ} />
        </label>
        <label className="flex flex-col gap-1 text-sm text-gray-700">
          Téléphone pour les recruteurs
          <input
            required
            type="tel"
            value={telephone}
            onChange={(e) => setTelephone(e.target.value)}
            maxLength={30}
            placeholder="06…"
            className={champ}
          />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm text-gray-700">
        Précisions <span className="text-xs text-gray-500">(type de stage, durée, entreprises à éviter…)</span>
        <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} className={`${champ} resize-y`} />
      </label>
      <label className="flex items-start gap-2 text-sm text-gray-700">
        <input
          type="checkbox"
          required
          checked={autorisation}
          onChange={(e) => setAutorisation(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-gray-300 text-indigo-600"
        />
        <span>
          J&apos;autorise Stages au Maroc à envoyer des candidatures en mon nom, avec mon CV et mes coordonnées, aux
          offres correspondant aux critères ci-dessus.
        </span>
      </label>
      <Erreur message={erreur} />
      <button type="submit" disabled={loading} className={boutonPrincipal}>
        {loading ? "Enregistrement…" : `Commander ${SERVICE_CANDIDATURES} candidatures (${SERVICE_PRIX_MAD} MAD) via WhatsApp`}
      </button>
      <p className="text-xs text-gray-500">
        Le paiement se fait sur WhatsApp ; la commande démarre dès réception.
      </p>
    </form>
  );
}
