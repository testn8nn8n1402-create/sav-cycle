import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tribu — on se voit quand ?",
  description:
    "Trouvez automatiquement la meilleure date pour Noël et les fêtes de famille à partir des agendas de chacun, et créez des défis à filmer entre proches.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#5b3cc4",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <header className="topbar">
          <Link href="/" className="brand">
            🫶 <span>Tribu</span>
          </Link>
          <nav className="topnav">
            <Link href="/planifier">Trouver un jour</Link>
            <Link href="/defis">Défis en famille</Link>
          </nav>
        </header>
        {children}
        <footer className="site">Tribu · fait pour les familles et les bandes de potes</footer>
      </body>
    </html>
  );
}
