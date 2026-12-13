import type {
  Profile,
  Recipe,
  WeekPlan,
  PlannedMeal,
  MealSlot,
  Diet,
} from "@/lib/types";
import { WEEKDAYS } from "@/lib/types";
import { RECIPES, getRecipe } from "@/lib/data/recipes";
import { getProduct } from "@/lib/data/products";
import { packPrice } from "@/lib/engine/pricing";
import { CHAINS } from "@/lib/data/chains";

// --- Compatibilité régime -------------------------------------------------
export function dietOk(recipe: Recipe, diet: Diet): boolean {
  if (diet === "omnivore") return true;
  if (diet === "sans_porc") return !(recipe.tags?.includes("porc"));
  if (diet === "vegetarien")
    return recipe.diet.includes("vegetarien") || recipe.diet.includes("vegan");
  if (diet === "vegan") return recipe.diet.includes("vegan");
  return true;
}

// --- Compatibilité équipement ---------------------------------------------
export function equipmentOk(recipe: Recipe, p: Profile): boolean {
  if (recipe.burnersNeeded > p.equipment.burners) return false;
  if (recipe.needsOven && !p.equipment.oven) return false;
  if (recipe.needsMicrowave && !p.equipment.microwave) return false;
  return true;
}

// --- Allergies -------------------------------------------------------------
function allergyOk(recipe: Recipe, allergies: string[]): boolean {
  if (allergies.length === 0) return true;
  const keys = allergies.map((a) => a.toLowerCase().trim()).filter(Boolean);
  if (keys.length === 0) return true;
  for (const ing of recipe.ingredients) {
    const prod = getProduct(ing.productId);
    const haystack = `${prod.name} ${(prod.tags ?? []).join(" ")}`.toLowerCase();
    if (keys.some((k) => haystack.includes(k))) return false;
  }
  return true;
}

// Coût d'une recette (par portion) estimé au prix médian des enseignes
// disponibles — sert à trier et à respecter le budget.
export function recipeCostPerServing(recipe: Recipe): number {
  let total = 0;
  for (const ing of recipe.ingredients) {
    const prod = getProduct(ing.productId);
    const prices = prod.availableAt.map((c) => packPrice(prod, c));
    const median = prices.sort((a, b) => a - b)[Math.floor(prices.length / 2)] ?? prod.refPriceChf;
    const pricePerUnit = median / prod.packSize;
    total += pricePerUnit * ing.qtyPerServing;
  }
  return total;
}

// Générateur pseudo-aléatoire déterministe (pour un plan reproductible par seed).
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PlanOptions {
  seed?: number;
}

// Sélectionne les recettes de la semaine en respectant équipement, régime,
// allergies et temps de prépa, en privilégiant les cuisines préférées et en
// essayant de tenir le budget. Évite les répétitions rapprochées.
export function generateWeekPlan(profile: Profile, opts: PlanOptions = {}): WeekPlan {
  const rng = mulberry32(opts.seed ?? 1);

  const candidates = RECIPES.filter(
    (r) =>
      dietOk(r, profile.diet) &&
      equipmentOk(r, profile) &&
      allergyOk(r, profile.allergies) &&
      r.prepMinutes <= profile.maxPrepMinutes,
  );

  if (candidates.length === 0) {
    return { meals: [], estimatedCostChf: 0 };
  }

  const preferred = new Set(profile.cuisines);
  const slots: MealSlot[] = profile.mealsPerDay >= 2 ? ["midi", "soir"] : ["soir"];
  if (profile.mealsPerDay === 3) slots.unshift("midi"); // (midi, midi, soir) — simplifié

  // Budget cible par portion pour rester sous le budget hebdo.
  const totalServings = WEEKDAYS.length * slots.length * profile.householdSize;
  const targetPerServing = totalServings > 0 ? profile.weeklyBudgetChf / totalServings : Infinity;

  // Score d'une recette : cuisine préférée + respect du budget + variété de slot.
  function score(r: Recipe, slot: MealSlot, usedCount: number): number {
    let s = rng() * 0.5; // bruit pour varier
    if (preferred.has(r.cuisine)) s += 2;
    if (r.slot && r.slot.includes(slot)) s += 1;
    const cost = recipeCostPerServing(r);
    if (cost <= targetPerServing) s += 1.2;
    else s -= (cost - targetPerServing) / Math.max(targetPerServing, 1);
    s -= usedCount * 1.5; // pénalise les répétitions
    return s;
  }

  const useCount = new Map<string, number>();
  const meals: PlannedMeal[] = [];
  let lastId = "";

  for (const day of WEEKDAYS) {
    for (const slot of slots) {
      const ranked = candidates
        .filter((r) => r.id !== lastId) // pas deux fois d'affilée
        .map((r) => ({ r, s: score(r, slot, useCount.get(r.id) ?? 0) }))
        .sort((a, b) => b.s - a.s);
      const pick = (ranked[0] ?? { r: candidates[0] }).r;
      useCount.set(pick.id, (useCount.get(pick.id) ?? 0) + 1);
      lastId = pick.id;
      meals.push({ day, slot, recipeId: pick.id, servings: profile.householdSize });
    }
  }

  const estimatedCostChf =
    Math.round(
      meals.reduce((sum, m) => sum + recipeCostPerServing(getRecipe(m.recipeId)) * m.servings, 0) * 100,
    ) / 100;

  return { meals, estimatedCostChf };
}

export { CHAINS };
