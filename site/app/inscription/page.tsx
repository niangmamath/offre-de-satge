import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { etudiantCourant } from "@/lib/etudiants";
import { cheminSur } from "@/lib/session-page";
import { PageCompte } from "@/components/espace/ui";
import { FormulaireInscription } from "@/components/espace/FormulairesCompte";

export const metadata: Metadata = {
  title: "Créer un compte",
  description: "Créez votre compte gratuit pour adapter votre CV aux offres de stage au Maroc grâce à l'IA.",
  robots: { index: false, follow: true },
};

export default async function Page(props: PageProps<"/inscription">) {
  const sp = await props.searchParams;
  const suivant = cheminSur(typeof sp.suivant === "string" ? sp.suivant : null);
  if (await etudiantCourant()) redirect(suivant);
  return (
    <PageCompte
      titre="Créer un compte"
      sousTitre="Gratuit. Déposez votre CV une fois, puis adaptez-le en un clic à chaque offre."
    >
      <FormulaireInscription suivant={suivant} />
    </PageCompte>
  );
}
