import type { Profile, WeekPlan, ShoppingList, OptimizationResult } from "@/lib/types";
import { generateWeekPlan } from "@/lib/engine/mealPlanner";
import { buildShoppingList } from "@/lib/engine/shoppingList";
import { optimize } from "@/lib/engine/optimizer";

export interface WeekBundle {
  plan: WeekPlan;
  list: ShoppingList;
  optimization: OptimizationResult;
}

// Pipeline complet : profil → plan de repas → liste de courses → optimisation.
export function buildWeek(profile: Profile, seed = 1): WeekBundle {
  const plan = generateWeekPlan(profile, { seed });
  const list = buildShoppingList(plan);
  const optimization = optimize(list, profile);
  return { plan, list, optimization };
}
