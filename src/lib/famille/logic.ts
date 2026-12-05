import { addDays } from "../dates";
import type { Completion } from "./types";

/** Petit hachage stable (FNV-1a) pour que toute la famille voie le même défi du jour. */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Défis proposés aujourd'hui : un ordre pseudo-aléatoire, fixe pour la journée, parmi les défis
 * pas encore faits avant aujourd'hui (un défi fait aujourd'hui reste affiché comme « fait »).
 */
export function dailyPicks(
  boardId: string,
  today: string,
  candidates: string[],
  completions: Record<string, Completion>,
  count = 5,
): string[] {
  const open = candidates.filter((id) => !completions[id] || completions[id].day >= today);
  return open
    .map((id) => ({ id, k: hash(`${boardId}:${today}:${id}`) }))
    .sort((a, b) => a.k - b.k)
    .slice(0, count)
    .map((x) => x.id);
}

/** Nombre de jours d'affilée avec au moins un défi fait (la série tient tant qu'hier compte). */
export function streak(days: Iterable<string>, today: string): number {
  const set = new Set(days);
  let day = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

export function leaderboard(completions: Completion[]): { name: string; count: number }[] {
  const counts = new Map<string, { name: string; count: number }>();
  for (const c of completions) {
    for (const name of c.by) {
      const key = name.trim().toLowerCase();
      const cur = counts.get(key) ?? { name: name.trim(), count: 0 };
      cur.count++;
      counts.set(key, cur);
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "fr"));
}
