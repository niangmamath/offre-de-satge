import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { etudiantCourant } from "@/lib/etudiants";
import { cheminSur } from "@/lib/session-page";
import { PageCompte } from "@/components/espace/ui";
import { FormulaireConnexion } from "@/components/espace/FormulairesCompte";

export const metadata: Metadata = { title: "Connexion", robots: { index: false, follow: false } };

export default async function Page(props: PageProps<"/connexion">) {
  const sp = await props.searchParams;
  const suivant = cheminSur(typeof sp.suivant === "string" ? sp.suivant : null);
  if (await etudiantCourant()) redirect(suivant);
  return (
    <PageCompte
      titre="Connexion"
      sousTitre={
        sp.reinitialise
          ? "Mot de passe modifié : connectez-vous avec le nouveau."
          : "Accédez à votre espace pour adapter votre CV aux offres de stage."
      }
    >
      <FormulaireConnexion suivant={suivant} />
    </PageCompte>
  );
}
