"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import BoutonDeconnexion from "./BoutonDeconnexion";

const LIENS = [
  { href: "/mon-espace", label: "Mes CV" },
  { href: "/mon-espace/adapter", label: "Adapter mon CV" },
  { href: "/mon-espace/candidatures", label: "On postule pour vous" },
  { href: "/mon-espace/compte", label: "Mon compte" },
];
const PREMIUM = "/mon-espace/premium";

// Navigation de l'espace étudiant : liens en ligne sur grand écran, menu
// hamburger sur mobile (fermé à chaque changement de page).
export default function NavEspace() {
  const chemin = usePathname();
  const [ouvert, setOuvert] = useState(false);
  useEffect(() => setOuvert(false), [chemin]);

  const actif = (href: string) =>
    href === "/mon-espace" ? chemin === href || chemin.startsWith("/mon-espace/cv") : chemin.startsWith(href);

  return (
    <>
      {/* Grand écran */}
      <nav className="hidden items-center gap-5 text-sm font-medium md:flex">
        {LIENS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={actif(l.href) ? "page" : undefined}
            className={actif(l.href) ? "text-white underline decoration-2 underline-offset-8" : "text-indigo-100 hover:text-white"}
          >
            {l.label}
          </Link>
        ))}
        <Link
          href={PREMIUM}
          className="rounded-full bg-white/15 px-3 py-0.5 text-white ring-1 ring-inset ring-white/30 hover:bg-white/25"
        >
          Premium
        </Link>
        <BoutonDeconnexion />
      </nav>

      {/* Mobile */}
      <div className="ml-auto flex shrink-0 items-center md:hidden">
        <button
          type="button"
          onClick={() => setOuvert((o) => !o)}
          aria-expanded={ouvert}
          aria-controls="menu-espace"
          aria-label={ouvert ? "Fermer le menu" : "Ouvrir le menu"}
          className="rounded-lg p-2 text-white hover:bg-white/15"
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
            {ouvert ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </div>
      {ouvert ? (
        <nav id="menu-espace" className="w-full border-t border-white/20 pt-2 md:hidden">
          <ul className="flex flex-col">
            {LIENS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  aria-current={actif(l.href) ? "page" : undefined}
                  className={`block rounded-lg px-3 py-2.5 text-base font-medium ${
                    actif(l.href) ? "bg-white/15 text-white" : "text-indigo-100 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {l.label}
                </Link>
              </li>
            ))}
            <li className="px-3 py-2">
              <Link
                href={PREMIUM}
                className="inline-block rounded-full bg-white/15 px-4 py-1.5 text-base font-medium text-white ring-1 ring-inset ring-white/30"
              >
                Premium
              </Link>
            </li>
            <li className="px-3 py-2.5">
              <BoutonDeconnexion />
            </li>
          </ul>
        </nav>
      ) : null}
    </>
  );
}
