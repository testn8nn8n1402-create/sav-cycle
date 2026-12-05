import Link from "next/link";
import { Icon } from "./Icon";

/** Le logo : une page de calendrier avec un jour entouré au feutre. */
function Logo() {
  return (
    <svg className="logo" viewBox="0 0 30 30" aria-hidden>
      <rect x="3" y="5" width="24" height="22" rx="5" fill="#fff" stroke="#17181c" strokeWidth="2.2" />
      <path d="M3.5 11h23M10 2.5v5M20 2.5v5" stroke="#17181c" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M12 15.4c3.4-1.6 8.2-.6 8.6 2.6.4 3-3.6 4.6-6.8 4-3.4-.6-4.4-3.4-2.4-5.4 1-1 2.6-1.4 4.2-1.4" fill="none" stroke="#d9302c" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function SiteHeader() {
  return (
    <header className="topbar">
      <Link href="/" className="brand" aria-label="Tribu, accueil">
        <Logo />
        <span>tribu</span>
      </Link>
      <nav className="topnav" aria-label="Menu">
        <Link href="/planifier">
          <Icon name="calendar" size={18} />
          Trouver un jour
        </Link>
        <Link href="/defis">
          <Icon name="dice" size={18} />
          Défis en famille
        </Link>
      </nav>
    </header>
  );
}
