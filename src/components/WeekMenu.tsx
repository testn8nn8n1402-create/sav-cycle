"use client";

import { useState } from "react";
import type { WeekPlan, Profile, Weekday } from "@/lib/types";
import { WEEKDAYS } from "@/lib/types";
import { CUISINE_LABELS } from "@/lib/types";
import { getRecipe } from "@/lib/data/recipes";
import { getProduct } from "@/lib/data/products";
import { recipeCostPerServing } from "@/lib/engine/mealPlanner";
import { chf, qtyLabel, capitalize } from "@/lib/format";

export function WeekMenu({ plan, profile }: { plan: WeekPlan; profile: Profile }) {
  const byDay = new Map<Weekday, typeof plan.meals>();
  for (const m of plan.meals) {
    const arr = byDay.get(m.day) ?? [];
    arr.push(m);
    byDay.set(m.day, arr);
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {WEEKDAYS.map((day) => {
        const meals = byDay.get(day) ?? [];
        if (meals.length === 0) return null;
        return (
          <div key={day} className="card">
            <div className="mb-3 text-sm font-bold uppercase tracking-wide text-brand-700">{capitalize(day)}</div>
            <div className="space-y-3">
              {meals.map((m, i) => (
                <MealRow key={`${day}-${i}`} recipeId={m.recipeId} slot={m.slot} servings={m.servings} profile={profile} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MealRow({
  recipeId,
  slot,
  servings,
  profile,
}: {
  recipeId: string;
  slot: string;
  servings: number;
  profile: Profile;
}) {
  const [open, setOpen] = useState(false);
  const r = getRecipe(recipeId);
  const cost = recipeCostPerServing(r) * servings;

  return (
    <div className="rounded-xl border border-ink-100">
      <button className="flex w-full items-start justify-between gap-2 p-3 text-left" onClick={() => setOpen((o) => !o)}>
        <div>
          <div className="text-[11px] font-semibold uppercase text-ink-400">{slot}</div>
          <div className="font-semibold text-ink-900">{r.title}</div>
          <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] text-ink-500">
            <Tag>{CUISINE_LABELS[r.cuisine]}</Tag>
            <Tag>⏱ {r.prepMinutes} min</Tag>
            {r.burnersNeeded > 0 && <Tag>🍳 {r.burnersNeeded} plaque{r.burnersNeeded > 1 ? "s" : ""}</Tag>}
            {r.burnersNeeded === 0 && <Tag>sans cuisson</Tag>}
            {r.needsOven && <Tag>four</Tag>}
            {r.needsMicrowave && <Tag>micro-ondes</Tag>}
          </div>
        </div>
        <div className="text-right">
          <div className="text-sm font-bold text-brand-700">{chf(cost)}</div>
          <div className="text-[11px] text-ink-400">{servings} pers.</div>
          <div className="mt-1 text-ink-300">{open ? "▲" : "▼"}</div>
        </div>
      </button>
      {open && (
        <div className="border-t border-ink-100 p-3 text-sm">
          <div className="mb-2 font-semibold text-ink-700">Ingrédients (pour {servings})</div>
          <ul className="mb-3 space-y-0.5 text-ink-600">
            {r.ingredients.map((ing) => {
              const p = getProduct(ing.productId);
              return (
                <li key={ing.productId}>
                  • {p.name.replace(/\s*\(.*\)$/, "")} — {qtyLabel(ing.qtyPerServing * servings, p.unit)}
                </li>
              );
            })}
          </ul>
          <div className="mb-1 font-semibold text-ink-700">Préparation</div>
          <ol className="list-decimal space-y-0.5 pl-5 text-ink-600">
            {r.steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

function Tag({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-ink-50 px-2 py-0.5">{children}</span>;
}
