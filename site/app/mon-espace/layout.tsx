import type { Metadata } from "next";
import Link from "next/link";
import { CapIcon } from "@/components/icons";
import NavEspace from "@/components/espace/NavEspace";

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
          <Link href="/" className="flex min-w-0 items-center gap-2 text-lg font-extrabold text-white">
            <CapIcon className="h-5 w-5 shrink-0" />
            Stages au Maroc
          </Link>
          <NavEspace />
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
