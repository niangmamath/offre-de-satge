import type { Metadata } from "next";
import { exigerEtudiant } from "@/lib/session-page";
import { listerDocuments } from "@/lib/cv";
import { getOffreBySlug } from "@/lib/db";
import FormulaireAdaptation from "@/components/espace/FormulaireAdaptation";

export const metadata: Metadata = { title: "Adapter mon CV" };

export default async function Page(props: PageProps<"/mon-espace/adapter">) {
  const sp = await props.searchParams;
  const slug = typeof sp.offre === "string" ? sp.offre.slice(0, 200) : "";
  const e = await exigerEtudiant(`/mon-espace/adapter${slug ? `?offre=${encodeURIComponent(slug)}` : ""}`);
  const [docs, o] = await Promise.all([listerDocuments(e.id), slug ? getOffreBySlug(slug) : null]);
  const bases = docs.filter((d) => d.type === "base" && d.statut === "termine").map((d) => ({ id: d.id, titre: d.titre }));
  const offre = o ? { slug: o.slug, poste: o.poste, entite: o.entite, ville: o.ville } : null;

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900">Adapter mon CV à une offre</h1>
      <p className="mt-1 text-sm text-gray-600">
        Choisissez une offre du site ou collez celle d&apos;une offre trouvée ailleurs (LinkedIn, site d&apos;entreprise…).
      </p>
      <div className="mt-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
        <FormulaireAdaptation bases={bases} offre={offre} />
      </div>
    </div>
  );
}
