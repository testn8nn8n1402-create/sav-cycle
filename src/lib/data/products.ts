import type { Product, ChainId } from "@/lib/types";

const ALL: ChainId[] = ["migros", "coop", "denner", "aldi", "lidl", "volg", "spar"];
const NO_VILLAGE: ChainId[] = ["migros", "coop", "denner", "aldi", "lidl"];

// ============================================================================
// Catalogue produits — « concepts produit » génériques avec prix de référence.
//
// ⚠️  Prix de référence représentatifs (CHF, conditionnement standard, enseigne
// « standard »). Le prix réel par enseigne = refPriceChf × priceIndex de
// l'enseigne (voir engine/pricing.ts).
// ============================================================================

export const PRODUCTS: Product[] = [
  // --- Féculents & basiques ---
  { id: "pasta", name: "Pâtes (500 g)", category: "Féculents", unit: "kg", packSize: 0.5, refPriceChf: 1.5, availableAt: ALL, budgetLine: true, tags: ["blé"] },
  { id: "rice", name: "Riz (1 kg)", category: "Féculents", unit: "kg", packSize: 1, refPriceChf: 2.8, availableAt: ALL, budgetLine: true },
  { id: "noodles", name: "Nouilles asiatiques (250 g)", category: "Féculents", unit: "kg", packSize: 0.25, refPriceChf: 2.6, availableAt: ["migros", "coop", "aldi", "lidl"], tags: ["blé"] },
  { id: "flour", name: "Farine (1 kg)", category: "Féculents", unit: "kg", packSize: 1, refPriceChf: 1.2, availableAt: ALL, budgetLine: true, tags: ["blé"] },
  { id: "oats", name: "Flocons d'avoine (500 g)", category: "Féculents", unit: "kg", packSize: 0.5, refPriceChf: 1.8, availableAt: ALL, budgetLine: true },
  { id: "bread", name: "Pain (500 g)", category: "Boulangerie", unit: "piece", packSize: 1, refPriceChf: 2.2, availableAt: ALL, tags: ["blé"] },
  { id: "tortillas", name: "Tortillas / wraps (x6)", category: "Boulangerie", unit: "pack", packSize: 1, refPriceChf: 2.9, availableAt: NO_VILLAGE, tags: ["blé"] },
  { id: "potatoes", name: "Pommes de terre (1 kg)", category: "Légumes", unit: "kg", packSize: 1, refPriceChf: 2.5, availableAt: ALL, budgetLine: true },

  // --- Protéines ---
  { id: "chicken-breast", name: "Blanc de poulet (1 kg)", category: "Viande & poisson", unit: "kg", packSize: 1, refPriceChf: 18.0, availableAt: ALL },
  { id: "minced-beef", name: "Viande hachée de bœuf (500 g)", category: "Viande & poisson", unit: "kg", packSize: 0.5, refPriceChf: 7.5, availableAt: ALL },
  { id: "salmon", name: "Filet de saumon (250 g)", category: "Viande & poisson", unit: "kg", packSize: 0.25, refPriceChf: 8.5, availableAt: ["migros", "coop"] },
  { id: "canned-tuna", name: "Thon en boîte (200 g)", category: "Épicerie", unit: "pack", packSize: 1, refPriceChf: 2.4, availableAt: ALL, budgetLine: true, tags: ["poisson"] },
  { id: "eggs", name: "Œufs (x6)", category: "Crèmerie", unit: "pack", packSize: 1, refPriceChf: 3.2, availableAt: ALL, budgetLine: true, tags: ["oeuf"] },
  { id: "tofu", name: "Tofu nature (200 g)", category: "Crèmerie", unit: "kg", packSize: 0.2, refPriceChf: 2.9, availableAt: NO_VILLAGE, tags: ["soja"] },
  { id: "lentils", name: "Lentilles sèches (500 g)", category: "Épicerie", unit: "kg", packSize: 0.5, refPriceChf: 2.2, availableAt: ALL },
  { id: "chickpeas", name: "Pois chiches (400 g)", category: "Épicerie", unit: "pack", packSize: 1, refPriceChf: 1.3, availableAt: ALL, budgetLine: true },

  // --- Crèmerie ---
  { id: "milk", name: "Lait (1 L)", category: "Crèmerie", unit: "l", packSize: 1, refPriceChf: 1.6, availableAt: ALL, budgetLine: true, tags: ["lait"] },
  { id: "butter", name: "Beurre (250 g)", category: "Crèmerie", unit: "kg", packSize: 0.25, refPriceChf: 3.2, availableAt: ALL, tags: ["lait"] },
  { id: "cream", name: "Crème (2.5 dl)", category: "Crèmerie", unit: "l", packSize: 0.25, refPriceChf: 1.7, availableAt: ALL, tags: ["lait"] },
  { id: "yogurt", name: "Yogourt nature (500 g)", category: "Crèmerie", unit: "kg", packSize: 0.5, refPriceChf: 1.6, availableAt: ALL, budgetLine: true, tags: ["lait"] },
  { id: "gruyere", name: "Gruyère (200 g)", category: "Crèmerie", unit: "kg", packSize: 0.2, refPriceChf: 4.5, availableAt: ALL, tags: ["lait"] },
  { id: "mozzarella", name: "Mozzarella (150 g)", category: "Crèmerie", unit: "pack", packSize: 1, refPriceChf: 1.8, availableAt: ALL, tags: ["lait"] },
  { id: "parmesan", name: "Parmesan râpé (120 g)", category: "Crèmerie", unit: "pack", packSize: 1, refPriceChf: 3.9, availableAt: NO_VILLAGE, tags: ["lait"] },
  { id: "cheese-cheddar", name: "Cheddar / fromage râpé (200 g)", category: "Crèmerie", unit: "pack", packSize: 1, refPriceChf: 3.5, availableAt: ["migros", "coop", "aldi", "lidl"], tags: ["lait"] },

  // --- Légumes ---
  { id: "onion", name: "Oignons (1 kg)", category: "Légumes", unit: "kg", packSize: 1, refPriceChf: 2.2, availableAt: ALL, budgetLine: true },
  { id: "garlic", name: "Ail (100 g)", category: "Légumes", unit: "kg", packSize: 0.1, refPriceChf: 1.5, availableAt: ALL },
  { id: "carrot", name: "Carottes (1 kg)", category: "Légumes", unit: "kg", packSize: 1, refPriceChf: 2.0, availableAt: ALL, budgetLine: true },
  { id: "tomato", name: "Tomates (500 g)", category: "Légumes", unit: "kg", packSize: 0.5, refPriceChf: 2.8, availableAt: ALL },
  { id: "pepper", name: "Poivrons (x2)", category: "Légumes", unit: "pack", packSize: 1, refPriceChf: 3.2, availableAt: ALL },
  { id: "zucchini", name: "Courgettes (500 g)", category: "Légumes", unit: "kg", packSize: 0.5, refPriceChf: 2.4, availableAt: ALL },
  { id: "spinach", name: "Épinards (300 g)", category: "Légumes", unit: "kg", packSize: 0.3, refPriceChf: 2.9, availableAt: ["migros", "coop", "aldi", "lidl"] },
  { id: "salad", name: "Salade verte (pièce)", category: "Légumes", unit: "piece", packSize: 1, refPriceChf: 1.8, availableAt: ALL },
  { id: "broccoli", name: "Brocoli (500 g)", category: "Légumes", unit: "kg", packSize: 0.5, refPriceChf: 2.6, availableAt: ALL },
  { id: "mushroom", name: "Champignons (250 g)", category: "Légumes", unit: "kg", packSize: 0.25, refPriceChf: 2.5, availableAt: ALL },
  { id: "cucumber", name: "Concombre (pièce)", category: "Légumes", unit: "piece", packSize: 1, refPriceChf: 1.5, availableAt: ALL },

  // --- Fruits ---
  { id: "apple", name: "Pommes (1 kg)", category: "Fruits", unit: "kg", packSize: 1, refPriceChf: 3.0, availableAt: ALL, budgetLine: true },
  { id: "banana", name: "Bananes (1 kg)", category: "Fruits", unit: "kg", packSize: 1, refPriceChf: 2.8, availableAt: ALL, budgetLine: true },
  { id: "lemon", name: "Citrons (x3)", category: "Fruits", unit: "pack", packSize: 1, refPriceChf: 2.0, availableAt: ALL },

  // --- Épicerie / placard ---
  { id: "canned-tomato", name: "Tomates pelées (400 g)", category: "Épicerie", unit: "pack", packSize: 1, refPriceChf: 1.2, availableAt: ALL, budgetLine: true },
  { id: "tomato-paste", name: "Concentré de tomate (200 g)", category: "Épicerie", unit: "pack", packSize: 1, refPriceChf: 1.1, availableAt: ALL },
  { id: "coconut-milk", name: "Lait de coco (400 ml)", category: "Épicerie", unit: "pack", packSize: 1, refPriceChf: 1.9, availableAt: NO_VILLAGE },
  { id: "soy-sauce", name: "Sauce soja (150 ml)", category: "Épicerie", unit: "pack", packSize: 1, refPriceChf: 2.8, availableAt: ALL, tags: ["soja", "blé"] },
  { id: "curry-paste", name: "Pâte de curry (110 g)", category: "Épicerie", unit: "pack", packSize: 1, refPriceChf: 2.9, availableAt: ["migros", "coop", "aldi", "lidl"] },
  { id: "pesto", name: "Pesto (190 g)", category: "Épicerie", unit: "pack", packSize: 1, refPriceChf: 2.9, availableAt: ALL, tags: ["lait", "fruits_a_coque"] },
  { id: "olive-oil", name: "Huile d'olive (500 ml)", category: "Épicerie", unit: "l", packSize: 0.5, refPriceChf: 5.9, availableAt: ALL, budgetLine: true },
  { id: "stock-cube", name: "Bouillon cube (x12)", category: "Épicerie", unit: "pack", packSize: 1, refPriceChf: 1.8, availableAt: ALL, budgetLine: true },
  { id: "beans-red", name: "Haricots rouges (400 g)", category: "Épicerie", unit: "pack", packSize: 1, refPriceChf: 1.3, availableAt: ALL, budgetLine: true },
  { id: "corn", name: "Maïs (285 g)", category: "Épicerie", unit: "pack", packSize: 1, refPriceChf: 1.4, availableAt: ALL, budgetLine: true },
  { id: "spices-mix", name: "Épices (lot)", category: "Épicerie", unit: "pack", packSize: 1, refPriceChf: 2.5, availableAt: ALL },
];

export const PRODUCT_BY_ID: Record<string, Product> = Object.fromEntries(
  PRODUCTS.map((p) => [p.id, p]),
);

export function getProduct(id: string): Product {
  const p = PRODUCT_BY_ID[id];
  if (!p) throw new Error(`Produit inconnu: ${id}`);
  return p;
}
