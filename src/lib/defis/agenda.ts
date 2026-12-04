import { addDays } from "../dates";
import type { ChallengeEntry } from "./types";

export function challengeDays(startDate: string, days: number): string[] {
  return Array.from({ length: days }, (_, i) => addDays(startDate, i));
}

/**
 * Répartit les demandes sur les jours du défi :
 * 1. placements forcés par le créateur ;
 * 2. jour souhaité par le proche, s'il reste de la place ;
 * 3. le reste, par ordre d'arrivée, sur le jour le moins chargé.
 * Ce qui ne rentre pas part « en réserve ».
 */
export function planAgenda(
  days: string[],
  entries: ChallengeEntry[],
  maxPerDay: number,
): { byDay: Record<string, ChallengeEntry[]>; reserve: ChallengeEntry[] } {
  const byDay: Record<string, ChallengeEntry[]> = Object.fromEntries(days.map((d) => [d, []]));
  const sorted = [...entries].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const queue: ChallengeEntry[] = [];
  const reserve: ChallengeEntry[] = [];

  for (const e of sorted) {
    if (e.assignedDay && byDay[e.assignedDay]) byDay[e.assignedDay].push(e);
    else if (e.assignedDay === "reserve") reserve.push(e);
    else queue.push(e);
  }

  const leftovers: ChallengeEntry[] = [];
  for (const e of queue) {
    const wanted = e.preferredDay && byDay[e.preferredDay];
    if (wanted && wanted.length < maxPerDay) wanted.push(e);
    else leftovers.push(e);
  }

  for (const e of leftovers) {
    let target: string | null = null;
    for (const d of days) {
      if (byDay[d].length >= maxPerDay) continue;
      if (target === null || byDay[d].length < byDay[target].length) target = d;
    }
    if (target) byDay[target].push(e);
    else reserve.push(e);
  }

  return { byDay, reserve };
}
