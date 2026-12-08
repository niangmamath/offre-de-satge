"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { cvEnTexte, normaliserCV, type Analyse, type CV, type StatutDocument } from "@/lib/cv-types";
import EditeurCV from "./EditeurCV";
import PanneauLettre from "./PanneauLettre";
import type { Lettre } from "@/lib/lettre-types";
import StatutBadge from "./StatutBadge";
import { boutonPrincipal, boutonSecondaire, envoyer, Erreur } from "./ui";

export type DocumentClient = {
  id: string;
  type: "base" | "adapte";
  titre: string;
  offre_slug: string | null;
  offre_titre: string | null;
  offre_entreprise: string | null;
  statut: StatutDocument;
  contenu: CV | null;
  contenu_ia: CV | null;
  analyse: Analyse | null;
  lettre: Lettre | null;
  erreur: string | null;
  position_file: number | null;
};

function Liste({ titre, items, ton }: { titre: string; items: string[]; ton: "vert" | "orange" | "indigo" | "rouge" }) {
  if (!items.length) return null;
  const couleurs = {
    vert: "border-emerald-200 bg-emerald-50 text-emerald-900",
    orange: "border-amber-200 bg-amber-50 text-amber-900",
    indigo: "border-indigo-200 bg-indigo-50 text-indigo-900",
    rouge: "border-red-200 bg-red-50 text-red-900",
  }[ton];
  return (
    <div className={`rounded-xl border p-4 ${couleurs}`}>
      <h3 className="text-sm font-semibold">{titre}</h3>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </div>
  );
}

function PanneauAnalyse({ analyse }: { analyse: Analyse }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xl font-bold text-white">
          {analyse.score_adequation}
          <span className="text-xs">%</span>
        </div>
        <div>
          <p className="font-semibold text-gray-900">Adéquation estimée avec l&apos;offre</p>
          <p className="text-sm text-gray-600">Estimation de l&apos;IA à partir de votre CV réel : un repère, pas une note.</p>
        </div>
      </div>
      <Liste titre="À vérifier avant d'envoyer" items={analyse.alertes} ton="rouge" />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Liste titre="Vos points forts pour cette offre" items={analyse.points_forts} ton="vert" />
        <Liste titre="Ce que l'offre demande et qui n'apparaît pas dans votre CV" items={analyse.competences_manquantes} ton="orange" />
      </div>
      <Liste titre="Conseils pour cette candidature" items={analyse.conseils} ton="indigo" />
    </section>
  );
}

function Attente({ doc, onRelance }: { doc: DocumentClient; onRelance: () => void }) {
  const [relance, setRelance] = useState(false);
  if (doc.statut === "erreur")
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6">
        <p className="font-semibold text-red-800">Le traitement n&apos;a pas abouti</p>
        <p className="mt-1 text-sm text-red-700">{doc.erreur}</p>
        <button
          type="button"
          disabled={relance}
          onClick={async () => {
            setRelance(true);
            await onRelance();
            setRelance(false);
          }}
          className={`${boutonPrincipal} mt-4`}
        >
          {relance ? "Relance…" : "Réessayer"}
        </button>
      </div>
    );
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-gray-200 bg-white p-10 text-center shadow-sm">
      <span className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600" aria-hidden />
      <p className="font-semibold text-gray-900">
        {doc.type === "base" ? "Analyse de votre CV en cours…" : "Adaptation de votre CV en cours…"}
      </p>
      <p className="text-sm text-gray-600">
        {doc.statut === "en_attente" && doc.position_file
          ? `${doc.position_file} demande(s) avant la vôtre. `
          : ""}
        Cela prend en général moins d&apos;une minute. Vous pouvez quitter cette page : le traitement continue.
      </p>
    </div>
  );
}

export default function VueDocument({ initial, premium }: { initial: DocumentClient; premium: boolean }) {
  const router = useRouter();
  const [doc, setDoc] = useState(initial);
  const [cv, setCv] = useState<CV | null>(initial.contenu ? normaliserCV(initial.contenu) : null);
  const [modifie, setModifie] = useState(false);
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState("");
  const [enregistrement, setEnregistrement] = useState(false);
  const debut = useRef(Date.now());

  // Suivi du traitement : interroge le serveur tant que le document n'est
  // pas prêt (toutes les 2,5 s, puis 6 s après une minute).
  useEffect(() => {
    if (doc.statut === "termine" || doc.statut === "erreur") return;
    let actif = true;
    const delai = Date.now() - debut.current > 60_000 ? 6000 : 2500;
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/cv/${doc.id}`, { cache: "no-store" });
        if (!actif) return;
        if (!res.ok) {
          setDoc((x) => ({ ...x })); // erreur passagère : on réessaie au tour suivant
          return;
        }
        const d = (await res.json()) as DocumentClient;
        setDoc(d);
        if (d.statut === "termine" && d.contenu) setCv(normaliserCV(d.contenu));
      } catch {
        // réseau coupé : on réessaie au tour suivant
        if (actif) setDoc((x) => ({ ...x }));
      }
    }, delai);
    return () => {
      actif = false;
      clearTimeout(t);
    };
  }, [doc]);

  // Prévient avant de quitter la page avec des modifications non enregistrées.
  useEffect(() => {
    if (!modifie) return;
    const avertir = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avertir);
    return () => window.removeEventListener("beforeunload", avertir);
  }, [modifie]);

  const enregistrer = useCallback(async (): Promise<boolean> => {
    if (!cv) return false;
    setEnregistrement(true);
    setErreur("");
    const r = await envoyer(`/api/cv/${doc.id}`, { contenu: cv }, "PUT");
    setEnregistrement(false);
    if (!r.ok) {
      setErreur(typeof r.data.error === "string" ? r.data.error : "L'enregistrement a échoué.");
      return false;
    }
    setModifie(false);
    setMessage("Modifications enregistrées.");
    setTimeout(() => setMessage(""), 3000);
    return true;
  }, [cv, doc.id]);

  async function telecharger() {
    if (modifie && !(await enregistrer())) return;
    window.location.href = `/api/cv/${doc.id}/pdf`;
  }

  async function copier() {
    if (!cv) return;
    try {
      await navigator.clipboard.writeText(cvEnTexte(cv));
      setMessage("Texte copié dans le presse-papiers.");
      setTimeout(() => setMessage(""), 3000);
    } catch {
      setErreur("Copie impossible sur ce navigateur.");
    }
  }

  async function supprimer() {
    if (!window.confirm("Supprimer définitivement ce CV ?")) return;
    const r = await envoyer(`/api/cv/${doc.id}`, {}, "DELETE");
    if (r.ok) {
      setModifie(false);
      router.push("/mon-espace");
      router.refresh();
    } else setErreur("La suppression a échoué.");
  }

  const pret = doc.statut === "termine" && cv;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href="/mon-espace" className="text-sm text-indigo-600 hover:underline">
            ← Mes CV
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-gray-900">
            {doc.type === "adapte" ? doc.offre_titre || doc.titre : doc.titre}
          </h1>
          <p className="text-sm text-gray-600">
            {doc.type === "adapte"
              ? `CV adapté${doc.offre_entreprise ? ` pour ${doc.offre_entreprise}` : ""}`
              : "CV de base"}
            {doc.offre_slug ? (
              <>
                {" · "}
                <Link href={`/offre/${doc.offre_slug}`} className="text-indigo-600 hover:underline">
                  voir l&apos;offre
                </Link>
              </>
            ) : null}
          </p>
        </div>
        <StatutBadge statut={doc.statut} />
      </div>

      {!pret ? (
        <Attente
          doc={doc}
          onRelance={async () => {
            const r = await envoyer(`/api/cv/${doc.id}/relancer`, {});
            if (r.ok) setDoc({ ...doc, statut: "en_attente", erreur: null });
            else setErreur(typeof r.data.error === "string" ? r.data.error : "La relance a échoué.");
          }}
        />
      ) : (
        <>
          {doc.type === "adapte" && doc.analyse ? <PanneauAnalyse analyse={doc.analyse} /> : null}
          {doc.type === "base" ? (
            <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-sm text-indigo-900">
              Vérifiez et corrigez si besoin la lecture de votre CV ci-dessous, puis{" "}
              <Link href="/mon-espace/adapter" className="font-semibold underline">
                adaptez-le à une offre
              </Link>
              .
            </div>
          ) : null}

          <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-white/95 p-3 shadow-sm backdrop-blur">
            <button type="button" onClick={enregistrer} disabled={!modifie || enregistrement} className={boutonPrincipal}>
              {enregistrement ? "Enregistrement…" : modifie ? "Enregistrer" : "Enregistré"}
            </button>
            <button type="button" onClick={telecharger} className={boutonSecondaire}>
              Télécharger le PDF
            </button>
            <button type="button" onClick={copier} className={boutonSecondaire}>
              Copier le texte
            </button>
            {doc.contenu_ia ? (
              <button
                type="button"
                onClick={() => {
                  if (!window.confirm("Remplacer vos modifications par la version proposée par l'IA ?")) return;
                  setCv(normaliserCV(doc.contenu_ia));
                  setModifie(true);
                }}
                className="text-sm font-medium text-gray-600 hover:text-gray-900"
              >
                Revenir à la version IA
              </button>
            ) : null}
            <button type="button" onClick={supprimer} className="ml-auto text-sm font-medium text-red-600 hover:text-red-800">
              Supprimer
            </button>
          </div>
          {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
          <Erreur message={erreur} />

          <EditeurCV
            cv={cv}
            onChange={(v) => {
              setCv(v);
              setModifie(true);
            }}
          />

          {doc.type === "adapte" ? (
            <PanneauLettre docId={doc.id} premium={premium} initiale={doc.lettre} nom={cv?.identite.nom ?? ""} />
          ) : null}
        </>
      )}
    </div>
  );
}
