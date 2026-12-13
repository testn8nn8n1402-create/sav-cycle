// ============================================================================
// Couche IA — génération de menus par un modèle open-source LOCAL (Ollama).
//
// L'IA n'a qu'un rôle : proposer un menu créatif et varié en CHOISISSANT parmi
// les recettes réelles de l'app (par leur id). Elle ne fixe jamais les prix.
// Le moteur déterministe reste la source de vérité : on valide chaque id, on
// recalcule le coût réel (conditionnements + enseigne la moins chère) et on
// VÉRIFIE le budget. Au moindre problème (IA indisponible, ids inventés, budget
// dépassé), on renvoie null et l'appelant retombe sur le moteur "règles".
//
// Aucune clé payante : le modèle tourne en local. Voir le README (section IA).
// ============================================================================

import type { Profile, WeekPlan, PlannedMeal, MealSlot } from "@/lib/types";
import { WEEKDAYS } from "@/lib/types";
import {
  candidateRecipes,
  recipeCostPerServing,
  minWeeklyBudget,
  slotsFor,
  weekCostChf,
} from "@/lib/engine/mealPlanner";

export interface AiPlanOptions {
  seed?: number;
}

function idsToMeals(ids: string[], profile: Profile, slots: MealSlot[]): PlannedMeal[] {
  const meals: PlannedMeal[] = [];
  let k = 0;
  for (const day of WEEKDAYS)
    for (const slot of slots)
      meals.push({ day, slot, recipeId: ids[k++], servings: profile.householdSize });
  return meals;
}

/**
 * Demande un menu hebdomadaire au modèle local. Renvoie un WeekPlan validé, ou
 * null si l'IA n'est pas configurée / échoue / sort du budget.
 */
export async function aiGenerateWeekPlan(
  profile: Profile,
  opts: AiPlanOptions = {},
): Promise<WeekPlan | null> {
  const base = process.env.OLLAMA_URL; // ex. http://127.0.0.1:11434
  if (!base) return null; // IA non configurée → moteur règles
  const model = process.env.OLLAMA_MODEL || "llama3.1";

  const cands = candidateRecipes(profile);
  if (cands.length === 0) return null;

  const slots = slotsFor(profile);
  const n = WEEKDAYS.length * slots.length;
  const budget = Math.max(profile.weeklyBudgetChf, minWeeklyBudget(profile));

  const catalog = cands
    .map((r) => ({
      id: r.id,
      plat: r.title,
      cuisine: r.cuisine,
      prix_portion_chf: Math.round(recipeCostPerServing(r) * 100) / 100,
    }))
    .sort((a, b) => a.prix_portion_chf - b.prix_portion_chf);

  const system =
    "Tu es un chef qui planifie des menus de semaine pour des étudiants en Suisse. " +
    "Tu choisis UNIQUEMENT des plats de la liste fournie, en renvoyant leurs id. " +
    "Tu réponds en JSON strict, sans texte autour.";

  const user =
    `Compose un menu pour ${n} repas (${slots.length}/jour sur 7 jours), ` +
    `${profile.householdSize} personne(s), budget maximum ${budget} CHF pour la semaine.\n` +
    `Contraintes:\n` +
    `- Utilise EXCLUSIVEMENT les id de la liste ci-dessous.\n` +
    `- Batch-cooking autorisé: tu peux répéter un plat sur la semaine pour tenir le budget, ` +
    `mais vise de la variété (idéalement 6 plats différents ou plus) et n'enchaîne pas deux fois le même plat.\n` +
    `- Équilibre: privilégie protéine + légumes, et alterne viande / poisson / végétarien.\n` +
    `- Ne dépasse pas le budget.\n` +
    `Liste des plats disponibles (id, plat, cuisine, prix par portion en CHF):\n` +
    `${JSON.stringify(catalog)}\n` +
    `Réponds STRICTEMENT au format: {"menu": ["id", ... exactement ${n} id]}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  let parsed: unknown;
  try {
    const res = await fetch(`${base.replace(/\/$/, "")}/api/chat`, {
      method: "POST",
      signal: controller.signal,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        format: "json",
        options: { temperature: 0.7 + ((opts.seed ?? 0) % 3) * 0.1 },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { message?: { content?: string } };
    parsed = JSON.parse(body.message?.content ?? "{}");
  } catch {
    return null; // timeout, réseau, JSON invalide…
  } finally {
    clearTimeout(timer);
  }

  const raw = (parsed as { menu?: unknown })?.menu;
  if (!Array.isArray(raw)) return null;

  const valid = new Set(cands.map((r) => r.id));
  let menu = raw.filter((id): id is string => typeof id === "string" && valid.has(id));

  // Trop d'id inventés / hors profil → on abandonne (fallback règles).
  if (menu.length < Math.ceil(n * 0.6)) return null;

  // Complète (batch) ou tronque pour obtenir exactement n repas.
  if (menu.length < n) {
    const basis = [...menu];
    let i = 0;
    while (menu.length < n) {
      menu.push(basis[i % basis.length]);
      i++;
    }
  } else if (menu.length > n) {
    menu = menu.slice(0, n);
  }

  const meals = idsToMeals(menu, profile, slots);

  // Garde-fou budget : l'IA propose, le moteur dispose. 2% de tolérance.
  if (weekCostChf(meals) > budget * 1.02) return null;

  const estimatedCostChf = Math.round(weekCostChf(meals) * 100) / 100;
  return { meals, estimatedCostChf };
}
