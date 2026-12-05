import Link from "next/link";

function Logo() {
  return (
    <svg className="logo" viewBox="0 0 40 40" aria-hidden>
      <rect width="40" height="40" rx="12" fill="#C8462B" />
      <path d="M20 29.5c-.4 0-9.5-5.3-9.5-11.6 0-3 2.3-5.4 5.1-5.4 1.9 0 3.4 1 4.4 2.6 1-1.6 2.5-2.6 4.4-2.6 2.8 0 5.1 2.4 5.1 5.4 0 6.3-9.1 11.6-9.5 11.6z" fill="#FFF7EE" />
    </svg>
  );
}

export function SiteHeader() {
  return (
    <header className="topbar">
      <Link href="/" className="brand" aria-label="Tribu, accueil">
        <Logo />
        <span>Tribu</span>
      </Link>
      <nav className="topnav" aria-label="Menu">
        <Link href="/planifier">📅 Trouver un jour</Link>
        <Link href="/defis">🎲 Défis en famille</Link>
      </nav>
    </header>
  );
}
