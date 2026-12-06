import type { StatutDocument } from "@/lib/cv-types";

const STYLE: Record<StatutDocument, { texte: string; classe: string }> = {
  en_attente: { texte: "En file d'attente", classe: "bg-gray-100 text-gray-700 ring-gray-500/20" },
  en_cours: { texte: "Analyse en cours…", classe: "bg-sky-50 text-sky-700 ring-sky-600/20" },
  termine: { texte: "Prêt", classe: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  erreur: { texte: "Échec", classe: "bg-red-50 text-red-700 ring-red-600/20" },
};

export default function StatutBadge({ statut }: { statut: StatutDocument }) {
  const s = STYLE[statut] ?? STYLE.en_attente;
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${s.classe}`}>
      {s.texte}
    </span>
  );
}
