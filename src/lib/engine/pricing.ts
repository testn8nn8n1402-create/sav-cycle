import type { ChainId, Product } from "@/lib/types";
import { CHAINS } from "@/lib/data/chains";

// Prix d'un conditionnement d'un produit dans une enseigne donnée.
// = prix de référence × indice de prix de l'enseigne.
// Les produits "premier prix" (M-Budget / Prix Garantie) bénéficient d'une
// remise supplémentaire chez Migros & Coop.
export function packPrice(product: Product, chain: ChainId): number {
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
