import type { ChainId, Product } from "@/lib/types";
import { CHAINS } from "@/lib/data/chains";
import { PRICE_SNAPSHOT } from "@/lib/data/priceSnapshot";

// Prix d'un conditionnement d'un produit dans une enseigne donnée.
//
// 1) Si un PRIX RÉEL existe dans le snapshot (produit par le scraping), on
//    l'utilise directement.
// 2) Sinon, prix de DÉMONSTRATION dérivé = prix de référence × indice de prix
//    de l'enseigne, avec remise sur les lignes "premier prix" (M-Budget /
//    Prix Garantie) chez Migros & Coop.
export function packPrice(product: Product, chain: ChainId): number {
  const real = PRICE_SNAPSHOT[product.id]?.[chain];
  if (typeof real === "number" && real > 0) return round2(real);

  const index = CHAINS[chain].priceIndex;
  let price = product.refPriceChf * index;
  if (product.budgetLine && (chain === "migros" || chain === "coop")) {
    price *= 0.82; // ligne premier prix
  }
  return round2(price);
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// Arrondi suisse au 0.05 le plus proche (prix affichés en magasin).
export function roundRappen(n: number): number {
  return Math.round(n * 20) / 20;
}
