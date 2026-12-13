"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Cuisine, Diet, Profile, Weekday } from "@/lib/types";
import { CUISINE_LABELS, DIET_LABELS, WEEKDAYS } from "@/lib/types";
import { DEFAULT_PROFILE, loadProfile, saveProfile } from "@/lib/profile";
import { CITY_NAMES, cityCenter } from "@/lib/data/stores";
import { capitalize } from "@/lib/format";

const STEPS = ["Foyer", "Cuisines", "Équipement", "Régime", "Livraison"];

export default function Onboarding() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile>(() => loadProfile() ?? DEFAULT_PROFILE);
  const [step, setStep] = useState(0);
  const [geoStatus, setGeoStatus] = useState<string>("");

  const set = <K extends keyof Profile>(key: K, value: Profile[K]) =>
    setProfile((p) => ({ ...p, [key]: value }));

  const toggleCuisine = (c: Cuisine) =>
    setProfile((p) => ({
      ...p,
      cuisines: p.cuisines.includes(c) ? p.cuisines.filter((x) => x !== c) : [...p.cuisines, c],
    }));

  const canNext = useMemo(() => {
    if (step === 1) return profile.cuisines.length > 0;
    return true;
  }, [step, profile.cuisines.length]);

  const finish = () => {
    saveProfile(profile);
    router.push("/dashboard");
  };

  const useGeo = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoStatus("Géolocalisation non disponible sur cet appareil.");
      return;
    }
    setGeoStatus("Localisation en cours…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        set("location", { lat: pos.coords.latitude, lng: pos.coords.longitude, label: "Ma position" });
        setGeoStatus("Position enregistrée ✓ — les magasins proches seront classés par distance.");
      },
      () => setGeoStatus("Accès refusé. Sélectionne ta ville à la place."),
      { enableHighAccuracy: false, timeout: 8000 },
    );
  };

  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <div className="mb-6">
        <div className="flex items-center justify-between text-xs font-semibold text-ink-400">
          <span>SAV Cycle · Configuration</span>
          <span>
            Étape {step + 1} / {STEPS.length}
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink-100">
          <div
            className="h-full rounded-full bg-brand-500 transition-all"
            style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
          />
        </div>
        <div className="mt-2 flex gap-2 text-xs text-ink-500">
          {STEPS.map((s, i) => (
            <span key={s} className={i === step ? "font-bold text-brand-700" : ""}>
              {s}
            </span>
          ))}
        </div>
      </div>

      <div className="card">
        {step === 0 && (
          <Section title="Ton foyer & ton budget" subtitle="Pour dimensionner les portions et viser le bon budget.">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">Personnes à nourrir</label>
                <Stepper value={profile.householdSize} min={1} max={8} onChange={(v) => set("householdSize", v)} />
              </div>
              <div>
                <label className="label">Repas / jour</label>
                <div className="flex gap-2">
                  {[1, 2, 3].map((n) => (
                    <button
                      key={n}
                      className={`chip ${profile.mealsPerDay === n ? "chip-on" : "chip-off"}`}
                      onClick={() => set("mealsPerDay", n as 1 | 2 | 3)}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-5">
              <label className="label">Budget courses / semaine : CHF {profile.weeklyBudgetChf}</label>
              <input
                type="range"
                min={30}
                max={250}
                step={5}
                value={profile.weeklyBudgetChf}
                onChange={(e) => set("weeklyBudgetChf", Number(e.target.value))}
                className="w-full accent-brand-600"
              />
              <div className="flex justify-between text-xs text-ink-400">
                <span>CHF 30</span>
                <span>CHF 250</span>
              </div>
            </div>
          </Section>
        )}

        {step === 1 && (
          <Section title="Tes cuisines préférées" subtitle="On privilégiera ces styles dans ton menu.">
            <div className="flex flex-wrap gap-2">
              {(Object.keys(CUISINE_LABELS) as Cuisine[]).map((c) => (
                <button
                  key={c}
                  className={`chip ${profile.cuisines.includes(c) ? "chip-on" : "chip-off"}`}
                  onClick={() => toggleCuisine(c)}
                >
                  {CUISINE_LABELS[c]}
                </button>
              ))}
            </div>
            {profile.cuisines.length === 0 && (
              <p className="mt-3 text-sm text-amber-600">Choisis au moins une cuisine.</p>
            )}
          </Section>
        )}

        {step === 2 && (
          <Section title="Ton équipement de cuisine" subtitle="On exclut les recettes que tu ne peux pas faire.">
            <div className="space-y-4">
              <div>
                <label className="label">Plaques de cuisson</label>
                <div className="flex gap-2">
                  {[2, 4].map((n) => (
                    <button
                      key={n}
                      className={`chip ${profile.equipment.burners === n ? "chip-on" : "chip-off"}`}
                      onClick={() => set("equipment", { ...profile.equipment, burners: n as 2 | 4 })}
                    >
                      {n} plaques
                    </button>
                  ))}
                </div>
              </div>
              <Toggle
                label="Four"
                on={profile.equipment.oven}
                onChange={(v) => set("equipment", { ...profile.equipment, oven: v })}
                hint="Nécessaire pour les gratins et plats au four."
              />
              <Toggle
                label="Micro-ondes"
                on={profile.equipment.microwave}
                onChange={(v) => set("equipment", { ...profile.equipment, microwave: v })}
                hint="Débloque les recettes express sans cuisson."
              />
            </div>
          </Section>
        )}

        {step === 3 && (
          <Section title="Régime & contraintes" subtitle="Pour filtrer les recettes qui te conviennent.">
            <div className="space-y-5">
              <div>
                <label className="label">Régime alimentaire</label>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(DIET_LABELS) as Diet[]).map((d) => (
                    <button
                      key={d}
                      className={`chip ${profile.diet === d ? "chip-on" : "chip-off"}`}
                      onClick={() => set("diet", d)}
                    >
                      {DIET_LABELS[d]}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="label">Allergies / ingrédients à éviter</label>
                <input
                  className="input"
                  placeholder="ex. lait, poisson, soja (séparés par des virgules)"
                  defaultValue={profile.allergies.join(", ")}
                  onChange={(e) =>
                    set(
                      "allergies",
                      e.target.value
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    )
                  }
                />
              </div>
              <div>
                <label className="label">Temps de prépa max : {profile.maxPrepMinutes} min / repas</label>
                <input
                  type="range"
                  min={10}
                  max={60}
                  step={5}
                  value={profile.maxPrepMinutes}
                  onChange={(e) => set("maxPrepMinutes", Number(e.target.value))}
                  className="w-full accent-brand-600"
                />
              </div>
            </div>
          </Section>
        )}

        {step === 4 && (
          <Section title="Localisation & livraison" subtitle="Pour trouver les magasins proches et t'envoyer ta liste.">
            <div className="space-y-5">
              <div>
                <label className="label">Ta ville</label>
                <select
                  className="input"
                  value={profile.city ?? ""}
                  onChange={(e) => {
                    const city = e.target.value;
                    const center = cityCenter(city);
                    set("city", city);
                    if (center) set("location", { ...center, label: city });
                  }}
                >
                  {CITY_NAMES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button className="btn-ghost mt-2 text-xs" onClick={useGeo}>
                  📍 Utiliser ma position exacte
                </button>
                {geoStatus && <p className="mt-2 text-xs text-ink-500">{geoStatus}</p>}
              </div>

              <div>
                <label className="label">Email (pour recevoir ta liste)</label>
                <input
                  className="input"
                  type="email"
                  placeholder="prenom@etu.ch"
                  value={profile.email ?? ""}
                  onChange={(e) => set("email", e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Jour des courses</label>
                  <select
                    className="input"
                    value={profile.shoppingDay}
                    onChange={(e) => set("shoppingDay", e.target.value as Weekday)}
                  >
                    {WEEKDAYS.map((d) => (
                      <option key={d} value={d}>
                        {capitalize(d)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Préférence</label>
                  <select
                    className="input"
                    value={profile.deliveryPreference}
                    onChange={(e) =>
                      set("deliveryPreference", e.target.value as Profile["deliveryPreference"])
                    }
                  >
                    <option value="peu_importe">Peu importe</option>
                    <option value="magasin">Magasin</option>
                    <option value="livraison">Livraison</option>
                  </select>
                </div>
              </div>
            </div>
          </Section>
        )}
      </div>

      <div className="mt-5 flex items-center justify-between">
        <button
          className="btn-ghost"
          onClick={() => (step === 0 ? router.push("/") : setStep((s) => s - 1))}
        >
          ← Retour
        </button>
        {step < STEPS.length - 1 ? (
          <button className="btn-primary" disabled={!canNext} onClick={() => setStep((s) => s + 1)}>
            Continuer →
          </button>
        ) : (
          <button className="btn-primary" onClick={finish}>
            Voir mon plan de la semaine 🎉
          </button>
        )}
      </div>
    </main>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="text-xl font-bold text-ink-900">{title}</h2>
      {subtitle && <p className="mt-1 text-sm text-ink-500">{subtitle}</p>}
      <div className="mt-5">{children}</div>
    </div>
  );
}

function Stepper({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-3">
      <button className="btn-ghost h-10 w-10 !px-0 text-lg" onClick={() => onChange(Math.max(min, value - 1))}>
        −
      </button>
      <span className="w-8 text-center text-lg font-bold">{value}</span>
      <button className="btn-ghost h-10 w-10 !px-0 text-lg" onClick={() => onChange(Math.min(max, value + 1))}>
        +
      </button>
    </div>
  );
}

function Toggle({ label, on, onChange, hint }: { label: string; on: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-ink-100 p-3">
      <div>
        <div className="font-semibold text-ink-800">{label}</div>
        {hint && <div className="text-xs text-ink-500">{hint}</div>}
      </div>
      <button
        className={`relative h-7 w-12 rounded-full transition ${on ? "bg-brand-500" : "bg-ink-200"}`}
        onClick={() => onChange(!on)}
        aria-pressed={on}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-6" : "left-1"}`}
        />
      </button>
    </div>
  );
}
