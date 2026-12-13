import type { Chain, ChainId } from "@/lib/types";

// ============================================================================
// Enseignes suisses + options de livraison.
//
// ⚠️  DONNÉES REPRÉSENTATIVES. Il n'existe aucune API publique de prix en temps
// réel des enseignes suisses. Les indices de prix et les frais de livraison
// ci-dessous sont des estimations réalistes (fin 2024), destinées à faire
// tourner l'algorithme. À remplacer par une vraie source quand elle existe.
// ============================================================================

export const CHAINS: Record<ChainId, Chain> = {
  migros: {
    id: "migros",
    name: "Migros",
    tier: "standard",
    priceIndex: 1.0,
    notes: "Marque premier prix : M-Budget. Aktions qui changent le mardi.",
    delivery: {
      provider: "Migros Online",
      flatFeeChf: 9.9,
      freeThresholdChf: null,
      minOrderChf: 0,
      leadTimeDays: 1,
      deliveryDays: ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"],
      notes: "Frais ~CHF 9.90/livraison. Créneaux parfois moins chers en journée.",
    },
  },
  coop: {
    id: "coop",
    name: "Coop",
    tier: "standard",
    priceIndex: 1.03,
    notes: "Marque premier prix : Prix Garantie. Aktions qui changent le mardi.",
    delivery: {
      provider: "coop.ch",
      flatFeeChf: 12.9,
      freeThresholdChf: 200,
      minOrderChf: 0,
      leadTimeDays: 1,
      deliveryDays: ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"],
      notes: "Frais ~CHF 12.90, livraison offerte dès CHF 200.",
    },
  },
  denner: {
    id: "denner",
    name: "Denner",
    tier: "discount",
    priceIndex: 0.88,
    notes: "Discounter (groupe Migros). Très bon pour l'épicerie et les boissons.",
  },
  aldi: {
    id: "aldi",
    name: "Aldi Suisse",
    tier: "discount",
    priceIndex: 0.8,
    notes: "Discounter : prix bas sur les basiques. Pas de livraison à domicile.",
  },
  lidl: {
    id: "lidl",
    name: "Lidl Suisse",
    tier: "discount",
    priceIndex: 0.8,
    notes: "Discounter : prix bas sur les basiques. Pas de livraison à domicile.",
  },
  volg: {
    id: "volg",
    name: "Volg",
    tier: "premium",
    priceIndex: 1.12,
    notes: "Épicerie de village, pratique mais plus chère.",
  },
  spar: {
    id: "spar",
    name: "Spar",
    tier: "standard",
    priceIndex: 1.08,
    notes: "Souvent en gare / proximité, un peu plus cher.",
  },
};

export const ALL_CHAINS: Chain[] = Object.values(CHAINS);

// Enseignes proposant la livraison à domicile.
export const DELIVERY_CHAINS: Chain[] = ALL_CHAINS.filter((c) => c.delivery);

// Fournisseur indépendant mentionné dans l'app (bio/local), non modélisé dans
// l'optimiseur de prix car son assortiment diffère.
export const EXTERNAL_DELIVERY_NOTE =
  "Farmy.ch livre aussi dans toute la Suisse (bio & local), mais avec un assortiment différent.";
