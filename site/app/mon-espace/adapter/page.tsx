import type { Metadata } from "next";
import { exigerEtudiant } from "@/lib/session-page";
import { listerDocuments } from "@/lib/cv";
import { lirePreferences } from "@/lib/etudiants";
import { getVillesAvecCompte } from "@/lib/categories";
import { statutPremium } from "@/lib/premium";
import FormulaireAdaptation from "@/components/espace/FormulaireAdaptation";

export const metadata: Metadata = { title: "Adapter mon CV" };

export default async function Page(props: PageProps<"/mon-espace/adapter">) {
  const sp = await props.searchParams;
  const slug = typeof sp.offre === "string" ? sp.offre.slice(0, 200) : "";
  const baseDemandee = typeof sp.base === "string" ? sp.base.slice(0, 40) : "";
  const retour = new URLSearchParams();
  if (slug) retour.set("offre", slug);
  if (baseDemandee) retour.set("base", baseDemandee);
  const e = await exigerEtudiant(`/mon-espace/adapter${retour.size ? `?${retour}` : ""}`);
  const [docs, preferences, villes, statut] = await Promise.all([
    listerDocuments(e.id),
    lirePreferences(e.id),
    getVillesAvecCompte(),
    statutPremium(e.id),
  ]);
  const bases = docs.filter((d) => d.type === "base" && d.statut === "termine").map((d) => ({ id: d.id, titre: d.titre }));
  // Villes sans le libellé générique « Maroc… » (offres sans ville précise).
  const listeVilles = villes.map((v) => v.ville).filter((v) => !v.startsWith("Maroc")).slice(0, 40);

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900">Adapter mon CV à une offre</h1>
      <p className="mt-1 text-sm text-gray-600">
        Choisissez une offre du site, recommandée d&apos;après votre CV, ou collez celle d&apos;une offre trouvée
        ailleurs (LinkedIn, site d&apos;entreprise…).
      </p>
      <div className="mt-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
        <FormulaireAdaptation
          bases={bases}
          baseInitiale={bases.some((b) => b.id === baseDemandee) ? baseDemandee : null}
          offreInitiale={slug || null}
          preferences={preferences}
          villes={listeVilles}
          statut={statut}
        />
      </div>
    </div>
  );
}
