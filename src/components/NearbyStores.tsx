"use client";

import type { Profile } from "@/lib/types";
import { nearestStores } from "@/lib/engine/geo";
import { CHAINS } from "@/lib/data/chains";

export function NearbyStores({ profile }: { profile: Profile }) {
  const point = profile.location ?? null;

  if (!point) {
    return (
      <div className="card">
        <h3 className="text-lg font-bold text-ink-900">📍 Magasins proches</h3>
        <p className="mt-2 text-sm text-ink-500">
          Active ta localisation ou choisis ta ville dans les réglages pour voir les magasins les plus proches.
        </p>
      </div>
    );
  }

  const stores = nearestStores(point, 8);

  return (
    <div className="card">
      <h3 className="text-lg font-bold text-ink-900">📍 Magasins proches</h3>
      <p className="mt-1 text-sm text-ink-500">
        Autour de {point.label ?? profile.city ?? "ta position"} — à vol d'oiseau.
      </p>
      <div className="mt-4 space-y-1.5">
        {stores.map((s) => (
          <div key={s.id} className="flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-ink-50">
            <div>
              <span className="font-medium text-ink-800">{s.name}</span>
              <span className="ml-2 text-xs text-ink-400">{CHAINS[s.chain].tier}</span>
            </div>
            <span className="text-sm font-semibold text-ink-600">{s.distanceKm.toFixed(1)} km</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-ink-400">Échantillon de magasins (démonstration), classés par distance.</p>
    </div>
  );
}
