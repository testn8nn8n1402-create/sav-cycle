"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", icon: "🏠", label: "Accueil", match: (p: string) => p === "/" },
  { href: "/planifier", icon: "📅", label: "Trouver un jour", match: (p: string) => p.startsWith("/planifier") || p.startsWith("/e/") },
  {
    href: "/defis",
    icon: "🎲",
    label: "Défis en famille",
    match: (p: string) => /^\/(defis|grands-defis|f\/|d\/)/.test(p),
  },
];

/** Barre d'onglets en bas de l'écran, à portée de pouce (téléphone seulement). */
export function BottomNav() {
  const path = usePathname() ?? "/";
  // Pages où l'on remplit un formulaire : on garde l'écran dégagé.
  if (/\/(repondre|participer)$/.test(path)) return null;
  return (
    <>
      <div className="bottom-nav-space" aria-hidden />
      <nav className="bottom-nav" aria-label="Menu">
        {TABS.map((t) => {
          const on = t.match(path);
          return (
            <Link key={t.href} href={t.href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}>
              <span className="bn-icon" aria-hidden>
                {t.icon}
              </span>
              <span className="bn-label">{t.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
