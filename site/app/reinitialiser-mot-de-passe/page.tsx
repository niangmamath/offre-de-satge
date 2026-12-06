import type { Metadata } from "next";
import { PageCompte } from "@/components/espace/ui";
import { FormulaireReinitialisation } from "@/components/espace/FormulairesCompte";

export const metadata: Metadata = { title: "Nouveau mot de passe", robots: { index: false, follow: false } };

export default async function Page(props: PageProps<"/reinitialiser-mot-de-passe">) {
  const sp = await props.searchParams;
  const jeton = typeof sp.jeton === "string" ? sp.jeton : "";
  return (
    <PageCompte titre="Nouveau mot de passe">
      {jeton ? (
        <FormulaireReinitialisation jeton={jeton} />
      ) : (
        <p className="text-sm text-gray-700">Lien incomplet : utilisez le lien reçu par email.</p>
      )}
    </PageCompte>
  );
}
