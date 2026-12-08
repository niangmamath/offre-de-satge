import type { Metadata } from "next";
import Link from "next/link";
import { CapIcon } from "@/components/icons";
import BoutonDeconnexion from "@/components/espace/BoutonDeconnexion";

// Espace privé : jamais indexé. Chaque page vérifie elle-même la session
// (exigerEtudiant) pour pouvoir revenir au bon endroit après connexion.
export const metadata: Metadata = {
  title: { default: "Mon espace", template: "%s · Mon espace · Stages au Maroc" },
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-col bg-gray-50">
      <header className="bg-gradient-to-br from-indigo-700 via-violet-700 to-fuchsia-700 px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2 text-lg font-extrabold text-white">
            <CapIcon className="h-5 w-5" />
            Stages au Maroc
          </Link>
          <nav className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm font-medium">
            <Link href="/mon-espace" className="text-indigo-100 hover:text-white">
              Mes CV
            </Link>
            <Link href="/mon-espace/adapter" className="text-indigo-100 hover:text-white">
              Adapter mon CV
            </Link>
            <Link href="/mon-espace/candidatures" className="text-indigo-100 hover:text-white">
              On postule pour vous
            </Link>
            <Link
              href="/mon-espace/premium"
              className="rounded-full bg-white/15 px-3 py-0.5 text-white ring-1 ring-inset ring-white/30 hover:bg-white/25"
            >
              Premium
            </Link>
            <Link href="/mon-espace/compte" className="text-indigo-100 hover:text-white">
              Mon compte
            </Link>
            <BoutonDeconnexion />
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
