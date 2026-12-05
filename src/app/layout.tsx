import type { Metadata, Viewport } from "next";
import { Familjen_Grotesk } from "next/font/google";
import { BottomNav } from "@/components/BottomNav";
import { SiteHeader } from "@/components/SiteHeader";
import { siteUrl } from "@/lib/site";
import "./globals.css";

const ui = Familjen_Grotesk({ subsets: ["latin"], display: "swap", variable: "--font-ui" });

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: "Tribu, le bon jour pour se voir en famille",
  description: "Chacun coche ses jours libres sur son téléphone, Tribu trouve le jour où toute la famille peut venir.",
  openGraph: {
    siteName: "Tribu",
    locale: "fr_FR",
    type: "website",
    title: "Tribu, le bon jour pour se voir en famille",
    description: "Chacun coche ses jours libres sur son téléphone, Tribu trouve le jour où toute la famille peut venir.",
    images: ["/og/accueil"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={ui.variable}>
      <body>
        <SiteHeader />
        {children}
        <footer className="site">Tribu, pour se voir plus souvent en famille.</footer>
        <BottomNav />
      </body>
    </html>
  );
}
