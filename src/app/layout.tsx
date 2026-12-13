import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SAV Cycle — Repas & courses malins en Suisse",
  description:
    "Planifie tes repas de la semaine, génère ta liste de courses optimisée selon ton budget, ton équipement et les prix suisses, et reçois-la par email.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f9150",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
