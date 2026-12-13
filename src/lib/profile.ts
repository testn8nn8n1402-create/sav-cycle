import type { Profile } from "@/lib/types";

const STORAGE_KEY = "sav-cycle.profile.v1";

export const DEFAULT_PROFILE: Profile = {
  householdSize: 1,
  weeklyBudgetChf: 70,
  mealsPerDay: 2,
  cuisines: ["italienne", "suisse", "asiatique"],
  diet: "omnivore",
  allergies: [],
  equipment: { burners: 2, oven: true, microwave: true },
  maxPrepMinutes: 40,
  city: "Lausanne",
  email: "",
  shoppingDay: "mardi",
  deliveryPreference: "peu_importe",
};

export function loadProfile(): Profile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return { ...DEFAULT_PROFILE, ...(JSON.parse(raw) as Partial<Profile>) };
  } catch {
    return null;
  }
}

export function saveProfile(profile: Profile): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
}

export function clearProfile(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}
