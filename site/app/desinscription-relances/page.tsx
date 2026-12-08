import type { Metadata } from "next";
import { PageCompte, boutonPrincipal } from "@/components/espace/ui";

export const metadata: Metadata = {
  title: "Ne plus recevoir les rappels",
  robots: { index: false, follow: false },
};

// Confirmation par bouton (POST) : les antivirus et aperçus de messagerie
// ouvrent les liens des emails, un simple GET désinscrirait par erreur.
export default async function Page(props: PageProps<"/desinscription-relances">) {
  const sp = await props.searchParams;
  const e = typeof sp.e === "string" ? sp.e : "";
  const t = typeof sp.t === "string" ? sp.t : "";
  const etat = typeof sp.etat === "string" ? sp.etat : "";

  return (
    <PageCompte titre="Rappels par email" sousTitre="Stages au Maroc">
      {etat === "ok" ? (
        <p className="text-sm text-gray-700">
          C&apos;est fait : vous ne recevrez plus nos rappels et offres. Les emails liés à votre compte (sécurité, abonnement
          en cours) restent envoyés.
        </p>
      ) : etat === "erreur" || !e || !t ? (
        <p className="text-sm text-gray-700">Ce lien n&apos;est pas valide. Écrivez-nous depuis la page Contact.</p>
      ) : (
        <form method="post" action="/api/compte/desinscription-relances" className="flex flex-col gap-4">
          <input type="hidden" name="e" value={e} />
          <input type="hidden" name="t" value={t} />
          <p className="text-sm text-gray-700">
            Vous ne recevrez plus nos rappels et offres par email. Les emails liés à votre compte restent envoyés.
          </p>
          <button type="submit" className={boutonPrincipal}>
            Ne plus recevoir les rappels
          </button>
        </form>
      )}
    </PageCompte>
  );
}
