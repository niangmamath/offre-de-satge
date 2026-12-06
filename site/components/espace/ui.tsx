import Link from "next/link";
import { CapIcon } from "@/components/icons";

// Éléments visuels partagés par les pages de compte et de l'espace étudiant.

export const champ =
  "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500";

export const boutonPrincipal =
  "inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:shadow-md disabled:opacity-60";

export const boutonSecondaire =
  "inline-flex items-center justify-center gap-2 rounded-full border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm transition hover:bg-gray-50 disabled:opacity-60";

/** Page centrée (connexion, inscription…). */
export function PageCompte({
  titre,
  sousTitre,
  children,
}: {
  titre: string;
  sousTitre?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-col bg-gray-50">
      <header className="bg-gradient-to-br from-indigo-700 via-violet-700 to-fuchsia-700 px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-md">
          <Link href="/" className="flex items-center gap-2 text-xl font-extrabold text-white">
            <CapIcon className="h-6 w-6" />
            Stages au Maroc
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-bold text-gray-900">{titre}</h1>
        {sousTitre ? <p className="mt-1 text-sm text-gray-600">{sousTitre}</p> : null}
        <div className="mt-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">{children}</div>
      </main>
    </div>
  );
}

export function Erreur({ message }: { message: string }) {
  return message ? (
    <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
      {message}
    </p>
  ) : null;
}

/** POST JSON vers une route de l'espace, renvoie { ok, data }. */
export async function envoyer(url: string, corps: unknown, methode = "POST") {
  try {
    const res = await fetch(url, {
      method: methode,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corps),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "Connexion impossible, vérifiez votre réseau." } };
  }
}
