import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import { BottomNav } from "@/components/BottomNav";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

const nunito = Nunito({ subsets: ["latin"], display: "swap", variable: "--font-nunito" });

export const metadata: Metadata = {
  title: "Tribu — on se voit quand ?",
  description:
    "Trouvez automatiquement le meilleur jour pour Noël et les fêtes de famille, et faites des petits défis ensemble, chaque jour.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FFF7EE",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={nunito.variable}>
      <body>
        <SiteHeader />
        {children}
        <footer className="site">Tribu · fait avec ❤️ pour les familles</footer>
        <BottomNav />
      </body>
    </html>
  );
}
