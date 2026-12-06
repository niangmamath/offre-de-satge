import type { Metadata } from "next";
import { exigerEtudiant } from "@/lib/session-page";
import { ChangerMotDePasse, SupprimerCompte } from "@/components/espace/FormulairesEspaceCompte";

export const metadata: Metadata = { title: "Mon compte" };

export default async function Page() {
  const e = await exigerEtudiant("/mon-espace/compte");
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Mon compte</h1>
        <p className="mt-1 text-sm text-gray-600">{e.email}</p>
      </div>
      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-semibold text-gray-900">Mot de passe</h2>
        <ChangerMotDePasse />
      </section>
      <section className="rounded-xl border border-red-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-semibold text-red-800">Supprimer mon compte</h2>
        <SupprimerCompte />
      </section>
    </div>
  );
}
