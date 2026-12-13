import type { WeekPlan, ShoppingList, ShoppingItem } from "@/lib/types";
import { getRecipe } from "@/lib/data/recipes";
import { getProduct } from "@/lib/data/products";

// Agrège un plan de la semaine en une liste de courses : additionne les
// quantités de chaque produit, puis convertit en nombre de conditionnements.
export function buildShoppingList(plan: WeekPlan): ShoppingList {
  const needed = new Map<string, number>();

  for (const meal of plan.meals) {
    const recipe = getRecipe(meal.recipeId);
    for (const ing of recipe.ingredients) {
      if (ing.optional) continue;
      const qty = ing.qtyPerServing * meal.servings;
      needed.set(ing.productId, (needed.get(ing.productId) ?? 0) + qty);
    }
  }

  const items: ShoppingItem[] = [];
  for (const [productId, neededQty] of needed) {
    const prod = getProduct(productId);
    const packs = Math.max(1, Math.ceil(round4(neededQty) / prod.packSize - 1e-9));
    items.push({
      productId,
      name: prod.name,
      category: prod.category,
      unit: prod.unit,
      neededQty: round2(neededQty),
      packs,
      packSize: prod.packSize,
      availableAt: prod.availableAt,
    });
  }

  items.sort((a, b) =>
    a.category === b.category ? a.name.localeCompare(b.name) : a.category.localeCompare(b.category),
  );

  return { items };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
