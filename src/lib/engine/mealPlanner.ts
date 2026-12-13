import type {
  Profile,
  Recipe,
  WeekPlan,
  PlannedMeal,
  MealSlot,
  Diet,
} from "@/lib/types";
import { WEEKDAYS } from "@/lib/types";
import { RECIPES } from "@/lib/data/recipes";
import { getProduct } from "@/lib/data/products";
import { packPrice } from "@/lib/engine/pricing";
import { CHAINS } from "@/lib/data/chains";
import { buildShoppingList } from "@/lib/engine/shoppingList";
import { buildStoreScenario } from "@/lib/engine/optimizer";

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

// Repas principaux planifiés (midi + soir). Le petit-déjeuner est géré dans
// l'aperçu interactif ; ici on reste sur le type MealSlot midi/soir.
export function slotsFor(profile: Profile): MealSlot[] {
  return profile.mealsPerDay >= 2 ? ["midi", "soir"] : ["soir"];
}

// Recettes compatibles avec le profil (régime, équipement, allergies, temps).
export function candidateRecipes(profile: Profile): Recipe[] {
  return RECIPES.filter(
    (r) =>
      dietOk(r, profile.diet) &&
      equipmentOk(r, profile) &&
      allergyOk(r, profile.allergies) &&
      r.prepMinutes <= profile.maxPrepMinutes,
  );
}

// Coût RÉEL d'une semaine : conditionnements arrondis + enseigne la moins chère.
// C'est ce coût (et non une moyenne par portion) qui pilote le respect du budget.
export function weekCostChf(meals: PlannedMeal[]): number {
  if (meals.length === 0) return 0;
  const list = buildShoppingList({ meals, estimatedCostChf: 0 });
  const scenario = buildStoreScenario(list);
  return scenario.split ? scenario.split.totalChf : scenario.primary.subtotalChf;
}

function roundRobin(recipes: Recipe[], n: number): string[] {
  const ids: string[] = [];
  for (let i = 0; i < n; i++) ids.push(recipes[i % recipes.length].id);
  return ids;
}

function idsToMeals(ids: string[], profile: Profile): PlannedMeal[] {
  const slots = slotsFor(profile);
  const meals: PlannedMeal[] = [];
  let k = 0;
  for (const day of WEEKDAYS)
    for (const slot of slots)
      meals.push({ day, slot, recipeId: ids[k++], servings: profile.householdSize });
  return meals;
}

// Répartit un multiset d'ids pour éviter deux fois le même plat deux repas de suite.
function spreadIds(ids: string[]): string[] {
  const count = new Map<string, number>();
  ids.forEach((id) => count.set(id, (count.get(id) ?? 0) + 1));
  const uniq = [...new Set(ids)];
  const out: string[] = [];
  while (out.length < ids.length) {
    uniq.sort((a, b) => (count.get(b) ?? 0) - (count.get(a) ?? 0));
    let pick = uniq.find((id) => (count.get(id) ?? 0) > 0 && id !== out[out.length - 1]);
    if (!pick) pick = uniq.find((id) => (count.get(id) ?? 0) > 0)!;
    out.push(pick);
    count.set(pick, (count.get(pick) ?? 0) - 1);
  }
  return out;
}

// Budget minimum réaliste : les K plats les moins chers, cuisinés en batch sur
// la semaine (le midi = reste de la veille). En dessous, rien n'est cohérent.
export function minWeeklyBudget(profile: Profile): number {
  const cands = candidateRecipes(profile);
  const slots = slotsFor(profile);
  const n = WEEKDAYS.length * slots.length;
  if (cands.length === 0 || n === 0) return 0;
  const cheap = [...cands].sort((a, b) => recipeCostPerServing(a) - recipeCostPerServing(b));
  const k = Math.min(cheap.length, n, 3);
  const ids = roundRobin(cheap.slice(0, k), n);
  return Math.ceil(weekCostChf(idsToMeals(ids, profile)));
}

// Plan déterministe (moteur "règles"), cohérent avec le budget :
// on part des plats les moins chers en batch, puis on introduit autant de
// plats différents que le budget le permet (le budget pilote la variété).
export function generateWeekPlan(profile: Profile, opts: PlanOptions = {}): WeekPlan {
  const rng = mulberry32(opts.seed ?? 1);
  const cands = candidateRecipes(profile);
  if (cands.length === 0) return { meals: [], estimatedCostChf: 0 };

  const slots = slotsFor(profile);
  const n = WEEKDAYS.length * slots.length;
  const budget = Math.max(profile.weeklyBudgetChf, minWeeklyBudget(profile));

  const cheap = [...cands].sort((a, b) => recipeCostPerServing(a) - recipeCostPerServing(b));
  const kMin = Math.min(cheap.length, n, 3);
  let ids = roundRobin(cheap.slice(0, kMin), n);

  const preferred = new Set(profile.cuisines);
  const pool = [...cands]
    .map((r) => ({ r, k: (preferred.has(r.cuisine) ? 1.5 : 0) + rng() }))
    .sort((a, b) => b.k - a.k);

  for (const { r } of pool) {
    if (ids.includes(r.id)) continue;
    const counts = new Map<string, number>();
    ids.forEach((id) => counts.set(id, (counts.get(id) ?? 0) + 1));
    let slot = -1;
    let rep = 1;
    ids.forEach((id, i) => {
      const c = counts.get(id) ?? 0;
      if (c > rep) {
        rep = c;
        slot = i;
      }
    });
    if (slot < 0) break; // déjà tout distinct
    const old = ids[slot];
    ids[slot] = r.id;
    if (weekCostChf(idsToMeals(ids, profile)) > budget) ids[slot] = old;
  }

  ids = spreadIds(ids);
  const meals = idsToMeals(ids, profile);
  const estimatedCostChf = Math.round(weekCostChf(meals) * 100) / 100;
  return { meals, estimatedCostChf };
}

export { CHAINS };
