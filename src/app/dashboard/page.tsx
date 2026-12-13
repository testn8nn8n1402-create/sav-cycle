"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Profile } from "@/lib/types";
import { loadProfile } from "@/lib/profile";
import { buildWeek } from "@/lib/engine/week";
import { chf } from "@/lib/format";
import { WeekMenu } from "@/components/WeekMenu";
import { ShoppingListView } from "@/components/ShoppingListView";
import { StoreCompare } from "@/components/StoreCompare";
import { DeliveryCard } from "@/components/DeliveryCard";
import { TimingTips } from "@/components/TimingTips";
import { NearbyStores } from "@/components/NearbyStores";
import { EmailPanel } from "@/components/EmailPanel";

type Tab = "menu" | "courses" | "magasins" | "livraison" | "timing" | "email";

const TABS: { id: Tab; label: string }[] = [
  { id: "menu", label: "🍽 Menu" },
  { id: "courses", label: "🛒 Courses" },
  { id: "magasins", label: "🏪 Magasins" },
  { id: "livraison", label: "🚚 Livraison" },
  { id: "timing", label: "🕑 Timing" },
  { id: "email", label: "📧 Email" },
];

export default function Dashboard() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [seed, setSeed] = useState(1);
  const [tab, setTab] = useState<Tab>("menu");

  useEffect(() => {
    const p = loadProfile();
    if (!p) {
      router.replace("/onboarding");
    } else {
      setProfile(p);
    }
  }, [router]);

  const bundle = useMemo(() => (profile ? buildWeek(profile, seed) : null), [profile, seed]);

  if (!profile || !bundle) {
    return <div className="flex min-h-screen items-center justify-center text-ink-400">Chargement…</div>;
  }

  const total = bundle.optimization.cheapestTotalChf;
  const overBudget = total > profile.weeklyBudgetChf;
  const emptyPlan = bundle.plan.meals.length === 0;

  return (
    <main className="mx-auto max-w-4xl px-4 pb-16 pt-6">
      {/* En-tête résumé */}
      <div className="card bg-gradient-to-br from-brand-700 to-brand-600 text-white">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide opacity-80">SAV Cycle · Suisse</div>
            <h1 className="mt-1 text-2xl font-extrabold">Ta semaine</h1>
            <div className="mt-1 text-sm opacity-90">
              {profile.householdSize} pers. · {profile.mealsPerDay} repas/j · {profile.city ?? "Suisse"} · courses le{" "}
              {profile.shoppingDay}
            </div>
          </div>
          <button
            className="rounded-xl bg-white/15 px-3 py-2 text-xs font-semibold hover:bg-white/25"
            onClick={() => router.push("/onboarding")}
          >
            ⚙️ Réglages
          </button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3">
          <Stat label="Total optimisé" value={chf(total)} />
          <Stat label="Budget visé" value={chf(profile.weeklyBudgetChf)} />
          <Stat
            label={overBudget ? "Dépassement" : "Marge"}
            value={chf(Math.abs(profile.weeklyBudgetChf - total))}
            tone={overBudget ? "warn" : "ok"}
          />
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
            onClick={() => setSeed((s) => s + 1)}
          >
            🔄 Regénérer le menu
          </button>
        </div>
      </div>

      {emptyPlan && (
        <div className="card mt-4 border-amber-200 bg-amber-50 text-amber-800">
          Aucune recette ne correspond à tes contraintes (équipement / régime / temps / allergies). Assouplis un critère
          dans les réglages.
        </div>
      )}

      {/* Onglets */}
      <div className="sticky top-0 z-10 -mx-4 mt-4 overflow-x-auto bg-ink-50/80 px-4 py-2 backdrop-blur">
        <div className="flex gap-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                tab === t.id ? "bg-brand-600 text-white" : "bg-white text-ink-600 hover:bg-ink-100"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4">
        {tab === "menu" && <WeekMenu plan={bundle.plan} profile={profile} />}
        {tab === "courses" && <ShoppingListView list={bundle.list} />}
        {tab === "magasins" && (
          <div className="space-y-4">
            <StoreCompare list={bundle.list} store={bundle.optimization.store} />
            <NearbyStores profile={profile} />
          </div>
        )}
        {tab === "livraison" && <DeliveryCard opt={bundle.optimization} />}
        {tab === "timing" && <TimingTips tips={bundle.optimization.bestTimeTips} />}
        {tab === "email" && <EmailPanel profile={profile} seed={seed} />}
      </div>

      <p className="mt-8 text-center text-xs text-ink-400">
        Prix basés sur un jeu de données suisse représentatif — pas de prix officiels en temps réel.
      </p>
    </main>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "ok" | "warn" }) {
  return (
    <div className="rounded-xl bg-white/10 p-3">
      <div className="text-[11px] uppercase tracking-wide opacity-80">{label}</div>
      <div className={`mt-0.5 text-lg font-extrabold ${tone === "warn" ? "text-amber-200" : ""}`}>{value}</div>
    </div>
  );
}
