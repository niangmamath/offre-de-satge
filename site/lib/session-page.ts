import { redirect } from "next/navigation";
import { etudiantCourant, type Etudiant } from "./etudiants";

/** Pour les pages de l'espace étudiant : renvoie l'étudiant connecté ou
 * redirige vers la connexion, en revenant ensuite sur `chemin`. */
export async function exigerEtudiant(chemin: string): Promise<Etudiant> {
  const e = await etudiantCourant();
  if (!e) redirect(`/connexion?suivant=${encodeURIComponent(chemin)}`);
  return e;
}

/** N'accepte que les chemins internes (évite les redirections ouvertes). */
export function cheminSur(suivant: string | undefined | null, defaut = "/mon-espace"): string {
  return suivant && suivant.startsWith("/") && !suivant.startsWith("//") ? suivant : defaut;
}
