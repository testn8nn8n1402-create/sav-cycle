import type { Store, ChainId } from "@/lib/types";

// ============================================================================
// Magasins physiques géolocalisés (échantillon représentatif pour les grandes
// villes suisses). Coordonnées approximatives autour du centre-ville.
//
// ⚠️  Échantillon de démonstration — pas un annuaire exhaustif. À remplacer par
// une vraie source (ex. OpenStreetMap / API des enseignes) pour la production.
// ============================================================================

interface CitySeed {
  city: string;
  lat: number;
  lng: number;
  chains: ChainId[];
}

const CITIES: CitySeed[] = [
  { city: "Lausanne", lat: 46.5197, lng: 6.6323, chains: ["migros", "coop", "denner", "aldi", "lidl", "spar"] },
  { city: "Genève", lat: 46.2044, lng: 6.1432, chains: ["migros", "coop", "denner", "aldi", "lidl", "spar"] },
  { city: "Fribourg", lat: 46.8065, lng: 7.1619, chains: ["migros", "coop", "denner", "aldi", "volg"] },
  { city: "Neuchâtel", lat: 46.9925, lng: 6.931, chains: ["migros", "coop", "denner", "lidl", "volg"] },
  { city: "Sion", lat: 46.2331, lng: 7.3606, chains: ["migros", "coop", "denner", "aldi"] },
  { city: "Berne", lat: 46.948, lng: 7.4474, chains: ["migros", "coop", "denner", "aldi", "lidl", "spar"] },
  { city: "Zürich", lat: 47.3769, lng: 8.5417, chains: ["migros", "coop", "denner", "aldi", "lidl", "spar"] },
  { city: "Bâle", lat: 47.5596, lng: 7.5886, chains: ["migros", "coop", "denner", "aldi", "lidl"] },
  { city: "Lucerne", lat: 47.0502, lng: 8.3093, chains: ["migros", "coop", "denner", "aldi", "volg"] },
  { city: "Lugano", lat: 46.0037, lng: 8.9511, chains: ["migros", "coop", "denner", "aldi", "lidl"] },
  { city: "Saint-Gall", lat: 47.4245, lng: 9.3767, chains: ["migros", "coop", "denner", "lidl", "spar"] },
  { city: "Winterthour", lat: 47.5001, lng: 8.7501, chains: ["migros", "coop", "denner", "aldi", "lidl"] },
];

const CHAIN_NAMES: Record<ChainId, string> = {
  migros: "Migros",
  coop: "Coop",
  denner: "Denner",
  aldi: "Aldi",
  lidl: "Lidl",
  volg: "Volg",
  spar: "Spar",
};

// Petit décalage déterministe pour éviter que tous les magasins d'une ville
// partagent exactement le même point.
function jitter(base: number, index: number, scale: number): number {
  const seq = [0.6, -0.4, 0.9, -0.8, 0.3, -0.6, 0.7];
  return base + (seq[index % seq.length] * scale) / 111; // ~ degrés pour ~ km
}

export const STORES: Store[] = CITIES.flatMap((seed) =>
  seed.chains.map((chain, i) => ({
    id: `${chain}-${seed.city.toLowerCase().replace(/[^a-z]/g, "")}`,
    chain,
    name: `${CHAIN_NAMES[chain]} ${seed.city}`,
    city: seed.city,
    lat: jitter(seed.lat, i, 0.8),
    lng: jitter(seed.lng, i + 3, 0.8),
  })),
);

export const CITY_NAMES: string[] = CITIES.map((c) => c.city);

export function cityCenter(city: string): { lat: number; lng: number } | null {
  const c = CITIES.find((x) => x.city.toLowerCase() === city.toLowerCase());
  return c ? { lat: c.lat, lng: c.lng } : null;
}
