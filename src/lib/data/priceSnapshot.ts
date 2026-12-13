import type { ChainId } from "@/lib/types";

// ============================================================================
// Snapshot de PRIX RÉELS — productId → enseigne → prix du conditionnement (CHF).
//
// Ce fichier est produit par le job de scraping (scripts/refresh-prices.mjs),
// qui tourne sur un serveur au réseau ouvert (PAS dans le sandbox Claude).
//
//   • Tant qu'il est VIDE → l'app utilise les prix de démonstration dérivés
//     (refPrice × indice d'enseigne). Aucune donnée réelle, mais tout marche.
//   • Dès qu'il est REMPLI → packPrice() utilise ces prix réels en priorité,
//     enseigne par enseigne, et retombe sur la démo pour ce qui manque.
//
// Format : { "pasta": { "migros": 1.50, "coop": 1.55, "aldi": 1.20 }, ... }
// ============================================================================

export type PriceSnapshot = Partial<Record<string, Partial<Record<ChainId, number>>>>;

export const PRICE_SNAPSHOT: PriceSnapshot = {};

export const SNAPSHOT_META: {
  updatedAt: string | null;
  source: "demo" | "scrape";
} = {
  updatedAt: null,
  source: "demo",
};

export function hasRealPrices(): boolean {
  return Object.keys(PRICE_SNAPSHOT).length > 0;
}
