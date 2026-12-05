import { addDays, daysBetween, eachDay, formatDayLong, formatRange, weekday, zonedTimeToUtcMs } from "../dates";
import type {
  BusyInterval,
  Candidate,
  EventSettings,
  Importance,
  ParticipantAvailability,
  ParticipantVerdict,
  PlanB,
  Reason,
  ScheduleResult,
  SplitPlan,
  Status,
  UnlockHint,
} from "./types";

export const IMPORTANCE_WEIGHT: Record<Importance, number> = {
  indispensable: 3,
  important: 2,
  bonus: 1,
};

const STATUS_VALUE: Record<Status, number> = { free: 1, partial: 0.5, busy: 0 };

/** Au-delà de cette part du créneau prise par un rendez-vous, la personne est considérée occupée. */
export const BUSY_RATIO = 0.4;

const IDEAL_DATE_BONUS = 6;
const IDEAL_DATE_BONUS_MAX = 10;
const PROXIMITY_BONUS = 3;
const PROXIMITY_DAYS = 7;
const WEEKDAY_BONUS = 4;
const PARTICIPANT_IDEAL_BONUS = 6;
const MISSING_INDISPENSABLE_PENALTY = 30;
const MAX_ALTERNATIVES = 4;

export function mergeIntervals(intervals: BusyInterval[]): BusyInterval[] {
  const sorted = intervals
    .filter((i) => Number.isFinite(i.start) && Number.isFinite(i.end) && i.end > i.start)
    .sort((a, b) => a.start - b.start);
  const out: BusyInterval[] = [];
  for (const cur of sorted) {
    const last = out[out.length - 1];
    if (last && cur.start <= last.end) last.end = Math.max(last.end, cur.end);
    else out.push({ ...cur });
  }
  return out;
}

function overlapMs(merged: BusyInterval[], start: number, end: number): number {
  let total = 0;
  for (const i of merged) {
    if (i.start >= end) break;
    if (i.end <= start) continue;
    total += Math.min(i.end, end) - Math.max(i.start, start);
  }
  return total;
}

/** Bornes UTC du créneau pour un jour donné (gère un créneau qui finit après minuit). */
export function slotBounds(day: string, settings: EventSettings): { start: number; end: number } {
  const start = zonedTimeToUtcMs(day, settings.slot.start, settings.timezone);
  const endDay = settings.slot.end <= settings.slot.start ? addDays(day, 1) : day;
  const end = zonedTimeToUtcMs(endDay, settings.slot.end, settings.timezone);
  return { start, end };
}

interface DayVerdict {
  status: Status;
  reason: Reason | null;
  ideal: boolean;
}

function evaluateDay(
  p: ParticipantAvailability,
  merged: BusyInterval[],
  day: string,
  settings: EventSettings,
): DayVerdict {
  const mark = p.marks[day];
  if (mark === "off") return { status: "busy", reason: "manuel", ideal: false };
  if (mark === "maybe") return { status: "partial", reason: "si-besoin", ideal: false };
  if (mark === "ideal") return { status: "free", reason: null, ideal: true };
  if (mark === "yes") return { status: "free", reason: null, ideal: false };

  const { start, end } = slotBounds(day, settings);
  const length = end - start;
  if (length <= 0) return { status: "free", reason: null, ideal: false };
  const ratio = overlapMs(merged, start, end) / length;
  if (ratio >= BUSY_RATIO) return { status: "busy", reason: "agenda", ideal: false };
  if (ratio > 0) return { status: "partial", reason: "agenda", ideal: false };
  return { status: "free", reason: null, ideal: false };
}

function combineDays(days: DayVerdict[]): Pick<ParticipantVerdict, "status" | "reason" | "ideal"> {
  const ideal = days.some((d) => d.ideal);
  if (days.every((d) => d.status === "free")) return { status: "free", reason: null, ideal };
  const reason =
    days.find((d) => d.status === "busy")?.reason ?? days.find((d) => d.status === "partial")?.reason ?? null;
  if (days.every((d) => d.status === "busy")) return { status: "busy", reason, ideal };
  return { status: "partial", reason, ideal };
}

function evaluateCandidate(
  dates: string[],
  people: { p: ParticipantAvailability; merged: BusyInterval[] }[],
  settings: EventSettings,
): Candidate {
  const verdicts: ParticipantVerdict[] = people.map(({ p, merged }) => ({
    participantId: p.id,
    name: p.name,
    importance: p.importance,
    ...combineDays(dates.map((day) => evaluateDay(p, merged, day, settings))),
  }));

  const counts = { free: 0, partial: 0, busy: 0 };
  let weighted = 0;
  let totalWeight = 0;
  for (const v of verdicts) {
    counts[v.status] += 1;
    const w = IMPORTANCE_WEIGHT[v.importance];
    weighted += w * STATUS_VALUE[v.status];
    totalWeight += w;
  }
  const attendance = totalWeight === 0 ? 1 : weighted / totalWeight;

  const perks: string[] = [];
  let bonus = 0;

  const idealHits = dates.filter((d) => settings.idealDates.includes(d)).length;
  if (idealHits > 0) {
    bonus += Math.min(IDEAL_DATE_BONUS_MAX, idealHits * IDEAL_DATE_BONUS);
    perks.push("Date idéale");
  } else if (settings.idealDates.length > 0) {
    // À défaut de la date idéale, on préfère une date proche (ex. le 26 plutôt que le 18 pour Noël).
    const distance = Math.min(
      ...settings.idealDates.flatMap((ideal) => dates.map((d) => Math.abs(daysBetween(d, ideal)))),
    );
    const closeness = Math.max(0, 1 - distance / PROXIMITY_DAYS);
    if (closeness > 0) {
      bonus += PROXIMITY_BONUS * closeness;
      if (distance <= 2) perks.push("Proche de la date idéale");
    }
  }

  if (settings.preferredWeekdays.length > 0 && dates.every((d) => settings.preferredWeekdays.includes(weekday(d)))) {
    bonus += WEEKDAY_BONUS;
    perks.push("Jour préféré");
  }

  const idealVotes = verdicts.filter((v) => v.ideal).length;
  if (idealVotes > 0 && verdicts.length > 0) {
    bonus += PARTICIPANT_IDEAL_BONUS * (idealVotes / verdicts.length);
    perks.push(idealVotes === 1 ? "1 personne la trouve idéale" : `${idealVotes} personnes la trouvent idéale`);
  }

  const missingIndispensable = verdicts
    .filter((v) => v.importance === "indispensable" && v.status === "busy")
    .map((v) => v.name);

  const score = attendance * 100 + bonus - missingIndispensable.length * MISSING_INDISPENSABLE_PENALTY;

  return {
    startDate: dates[0],
    dates,
    score: Math.round(score * 10) / 10,
    attendance,
    counts,
    verdicts,
    missingIndispensable,
    perks,
  };
}

function overlaps(a: Candidate, b: Candidate): boolean {
  return a.dates.some((d) => b.dates.includes(d));
}

function attendeeIds(c: Candidate): Set<string> {
  return new Set(c.verdicts.filter((v) => v.status !== "busy").map((v) => v.participantId));
}

function findSplit(ranked: Candidate[], everyone: { id: string; name: string }[]): SplitPlan | null {
  const best = ranked[0];
  if (!best) return null;
  const bestCoverage = attendeeIds(best).size;
  let found: { a: Candidate; b: Candidate; coverage: number; scoreSum: number } | null = null;
  // On se limite aux meilleurs créneaux pour garder des propositions sensées.
  const pool = ranked.slice(0, 40);
  for (let i = 0; i < pool.length; i++) {
    const aIds = attendeeIds(pool[i]);
    for (let j = i + 1; j < pool.length; j++) {
      if (overlaps(pool[i], pool[j])) continue;
      const union = new Set([...aIds, ...attendeeIds(pool[j])]);
      const coverage = union.size;
      const scoreSum = pool[i].score + pool[j].score;
      if (!found || coverage > found.coverage || (coverage === found.coverage && scoreSum > found.scoreSum)) {
        found = { a: pool[i], b: pool[j], coverage, scoreSum };
      }
    }
  }
  if (!found || found.coverage <= bestCoverage) return null;
  const [first, second] = found.a.startDate < found.b.startDate ? [found.a, found.b] : [found.b, found.a];
  const inFirst = attendeeIds(first);
  const inSecond = attendeeIds(second);
  const nameOf = (id: string) => everyone.find((p) => p.id === id)?.name ?? id;
  const ids = everyone.map((p) => p.id);
  return {
    first,
    second,
    both: ids.filter((id) => inFirst.has(id) && inSecond.has(id)).map(nameOf),
    onlyFirst: ids.filter((id) => inFirst.has(id) && !inSecond.has(id)).map(nameOf),
    onlySecond: ids.filter((id) => !inFirst.has(id) && inSecond.has(id)).map(nameOf),
    missing: ids.filter((id) => !inFirst.has(id) && !inSecond.has(id)).map(nameOf),
  };
}

function findUnlocks(ranked: Candidate[]): UnlockHint[] {
  const hints: UnlockHint[] = [];
  const seenBlockers = new Set<string>();
  for (const c of ranked) {
    if (c.counts.busy !== 1) continue;
    const blocker = c.verdicts.find((v) => v.status === "busy");
    if (!blocker || seenBlockers.has(blocker.participantId)) continue;
    seenBlockers.add(blocker.participantId);
    hints.push({ candidate: c, blockerId: blocker.participantId, blockerName: blocker.name });
    if (hints.length >= 3) break;
  }
  return hints;
}

function headcount(c: Candidate): number {
  return c.counts.free + c.counts.partial;
}

function buildHeadline(best: Candidate | null, total: number, pending: number): string {
  if (!best) return "Aucune date possible sur cette période : élargissez la période ou retirez des dates exclues.";
  const when = formatRange(best.dates);
  const pendingNote = pending > 0 ? ` (en attendant ${pending} réponse${pending > 1 ? "s" : ""})` : "";
  if (total === 0) return `Ajoutez des participants pour trouver la meilleure date.`;
  if (best.counts.busy === 0 && best.counts.partial === 0) {
    return `🎉 ${capitalize(when)} : tout le monde est disponible${pendingNote} !`;
  }
  if (best.counts.busy === 0) {
    return `👍 ${capitalize(when)} : tout le monde peut venir, certains avec une petite contrainte${pendingNote}.`;
  }
  const missing = best.verdicts.filter((v) => v.status === "busy").map((v) => v.name);
  return `🤏 ${capitalize(when)} réunit ${headcount(best)} personne${headcount(best) > 1 ? "s" : ""} sur ${total} (il manque ${listFr(missing)})${pendingNote}.`;
}

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function listFr(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} et ${names[names.length - 1]}`;
}

/**
 * Cœur du système : évalue chaque date de départ possible dans la période,
 * classe les créneaux et prépare des solutions de repli.
 */
export function findBestDates(settings: EventSettings, participants: ParticipantAvailability[]): ScheduleResult {
  const responded = participants.filter((p) => p.responded);
  const pending = participants.filter((p) => !p.responded).map((p) => ({ id: p.id, name: p.name }));
  const people = responded.map((p) => ({ p, merged: mergeIntervals(p.busy) }));
  const duration = Math.max(1, Math.min(14, Math.floor(settings.durationDays)));

  const excluded = new Set(settings.excludedDates);
  const candidates: Candidate[] = [];
  for (const start of eachDay(settings.windowStart, settings.windowEnd)) {
    const dates = Array.from({ length: duration }, (_, i) => addDays(start, i));
    if (dates[dates.length - 1] > settings.windowEnd) break;
    if (dates.some((d) => excluded.has(d))) continue;
    candidates.push(evaluateCandidate(dates, people, settings));
  }

  const ranked = [...candidates].sort((a, b) => b.score - a.score || a.startDate.localeCompare(b.startDate));
  const best = ranked[0] ?? null;

  const alternatives: Candidate[] = [];
  for (const c of ranked.slice(1)) {
    if (alternatives.length >= MAX_ALTERNATIVES) break;
    if (best && overlaps(best, c)) continue;
    if (alternatives.some((a) => overlaps(a, c))) continue;
    alternatives.push(c);
  }

  const perfectCount = ranked.filter((c) => c.counts.busy === 0 && c.counts.partial === 0).length;

  let planB: PlanB | null = null;
  if (best && people.length > 0 && best.counts.busy > 0) {
    const everyone = responded.map((p) => ({ id: p.id, name: p.name }));
    const byHeadcount = [...ranked].sort(
      (a, b) => headcount(b) - headcount(a) || b.score - a.score || a.startDate.localeCompare(b.startDate),
    );
    const mostPeople = byHeadcount[0] && headcount(byHeadcount[0]) > headcount(best) ? byHeadcount[0] : null;
    const allIndispensables =
      best.missingIndispensable.length > 0
        ? (ranked.find((c) => c.missingIndispensable.length === 0) ?? null)
        : null;
    planB = {
      split: findSplit(ranked, everyone),
      unlocks: findUnlocks(ranked),
      mostPeople,
      allIndispensables,
      widenWindow: best.attendance < 0.6,
    };
  }

  return {
    ranked,
    best,
    alternatives,
    perfectCount,
    planB,
    pending,
    headline: buildHeadline(best, responded.length, pending.length),
  };
}

/** Phrase courte pour expliquer un créneau. */
export function describeCandidate(c: Candidate): string {
  const busy = c.verdicts.filter((v) => v.status === "busy").map((v) => v.name);
  const partial = c.verdicts.filter((v) => v.status === "partial").map((v) => v.name);
  const parts: string[] = [];
  if (busy.length === 0 && partial.length === 0) parts.push("Tout le monde est libre");
  if (busy.length > 0) parts.push(`Absent·e${busy.length > 1 ? "s" : ""} : ${listFr(busy)}`);
  if (partial.length > 0) parts.push(`Avec contrainte : ${listFr(partial)}`);
  return parts.join(" · ");
}

export { formatDayLong };

/** Statut jour par jour d'une personne sur toute la période (pour la grille). */
export function dayStatuses(
  settings: EventSettings,
  p: ParticipantAvailability,
): Record<string, { status: Status; reason: Reason | null }> {
  const merged = mergeIntervals(p.busy);
  const out: Record<string, { status: Status; reason: Reason | null }> = {};
  for (const day of eachDay(settings.windowStart, settings.windowEnd)) {
    const v = evaluateDay(p, merged, day, settings);
    out[day] = { status: v.status, reason: v.reason };
  }
  return out;
}
