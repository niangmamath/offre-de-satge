import type { Metadata } from "next";
import { exigerEtudiant } from "@/lib/session-page";
import FormulaireNouveauCV from "@/components/espace/FormulaireNouveauCV";

export const metadata: Metadata = { title: "Ajouter un CV" };

export default async function Page() {
  await exigerEtudiant("/mon-espace/nouveau-cv");
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900">Ajouter un CV</h1>
      <p className="mt-1 text-sm text-gray-600">
        Ce CV de base servira à créer des versions adaptées à chaque offre.
      </p>
      <div className="mt-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
        <FormulaireNouveauCV />
      </div>
    </div>
  );
}
