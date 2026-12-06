import type { Metadata } from "next";
import { PageCompte } from "@/components/espace/ui";
import { FormulaireMotDePasseOublie } from "@/components/espace/FormulairesCompte";

export const metadata: Metadata = { title: "Mot de passe oublié", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <PageCompte titre="Mot de passe oublié" sousTitre="Recevez par email un lien pour choisir un nouveau mot de passe.">
      <FormulaireMotDePasseOublie />
    </PageCompte>
  );
}
