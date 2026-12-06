import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { exigerEtudiant } from "@/lib/session-page";
import { lireDocument } from "@/lib/cv";
import VueDocument from "@/components/espace/VueDocument";

export const metadata: Metadata = { title: "Mon CV" };

export default async function Page(props: PageProps<"/mon-espace/cv/[id]">) {
  const { id } = await props.params;
  const e = await exigerEtudiant(`/mon-espace/cv/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const doc = await lireDocument(e.id, id);
  if (!doc) notFound();
  return (
    <VueDocument
      initial={{
        id: doc.id,
        type: doc.type,
        titre: doc.titre,
        offre_slug: doc.offre_slug,
        offre_titre: doc.offre_titre,
        offre_entreprise: doc.offre_entreprise,
        statut: doc.statut,
        contenu: doc.contenu,
        contenu_ia: doc.contenu_ia,
        analyse: doc.analyse,
        erreur: doc.erreur,
        position_file: doc.position_file,
      }}
    />
  );
}
