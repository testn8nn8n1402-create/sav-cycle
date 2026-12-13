import type { Store } from "@/lib/types";
import { STORES } from "@/lib/data/stores";

// Distance à vol d'oiseau (km) entre deux points — formule de Haversine.
export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export interface StoreWithDistance extends Store {
  distanceKm: number;
}

// Magasins les plus proches d'un point, triés par distance.
export function nearestStores(
  point: { lat: number; lng: number },
  limit = 8,
): StoreWithDistance[] {
  return STORES.map((s) => ({ ...s, distanceKm: haversineKm(point, s) }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
}
