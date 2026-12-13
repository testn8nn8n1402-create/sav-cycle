// ============================================================================
// POST /api/plan — génère le plan de la semaine.
//
// 1. Clampe le budget au minimum réaliste (impossible de descendre en dessous).
// 2. Essaie l'IA locale (Ollama) si OLLAMA_URL est défini.
// 3. Sinon — ou si l'IA échoue/dépasse le budget — utilise le moteur "règles".
// 4. Construit la liste de courses et l'optimisation (magasins + livraison).
//
// Corps attendu : { profile: Profile, seed?: number }  (ou directement Profile).
// ============================================================================

import type { Profile } from "@/lib/types";
import { generateWeekPlan, minWeeklyBudget } from "@/lib/engine/mealPlanner";
import { aiGenerateWeekPlan } from "@/lib/ai/menuAI";
import { buildShoppingList } from "@/lib/engine/shoppingList";
import { optimize } from "@/lib/engine/optimizer";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let profile: Profile;
  let seed = 1;
  try {
    const body = await req.json();
    profile = (body?.profile ?? body) as Profile;
    if (body?.seed) seed = Number(body.seed) || 1;
  } catch {
    return Response.json({ error: "Corps JSON invalide." }, { status: 400 });
  }

  if (!profile || typeof profile.weeklyBudgetChf !== "number" || !profile.diet) {
    return Response.json({ error: "Profil invalide." }, { status: 400 });
  }

  const minBudgetChf = minWeeklyBudget(profile);
  // On ne laisse pas passer un budget incohérent : on le remonte au minimum.
  const effective: Profile = {
    ...profile,
    weeklyBudgetChf: Math.max(profile.weeklyBudgetChf, minBudgetChf),
  };

  let engine: "ai" | "rules" = "rules";
  let plan = await aiGenerateWeekPlan(effective, { seed }).catch(() => null);
  if (plan && plan.meals.length > 0) {
    engine = "ai";
  } else {
    plan = generateWeekPlan(effective, { seed });
  }

  const list = buildShoppingList(plan);
  const optimization = optimize(list, effective);

  return Response.json({
    engine, // "ai" si le modèle local a produit un menu valide, sinon "rules"
    budgetAdjusted: effective.weeklyBudgetChf > profile.weeklyBudgetChf,
    minBudgetChf,
    budgetUsedChf: effective.weeklyBudgetChf,
    plan,
    list,
    optimization,
  });
}
