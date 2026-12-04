/**
 * Petits utilitaires de dates sans dépendance.
 * Les jours sont manipulés en chaînes "YYYY-MM-DD" (jour civil, sans fuseau),
 * les instants en millisecondes UTC.
 */

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const HHMM = /^([01]\d|2[0-4]):([0-5]\d)$/;

export function isIsoDay(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DAY.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isHhMm(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const m = HHMM.exec(value);
  if (!m) return false;
  return !(m[1] === "24" && m[2] !== "00");
}

export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || tz.length === 0 || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function parseDay(day: string): [number, number, number] {
  const [y, m, d] = day.split("-").map(Number);
  return [y, m, d];
}

function formatDay(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = parseDay(day);
  return formatDay(new Date(Date.UTC(y, m - 1, d + n)));
}

/** Liste des jours de `start` à `end` inclus. */
export function eachDay(start: string, end: string): string[] {
  const out: string[] = [];
  for (let day = start; day <= end; day = addDays(day, 1)) {
    out.push(day);
    if (out.length > 400) break; // garde-fou
  }
  return out;
}

export function daysBetween(start: string, end: string): number {
  const [y1, m1, d1] = parseDay(start);
  const [y2, m2, d2] = parseDay(end);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

/** 0 = dimanche … 6 = samedi */
export function weekday(day: string): number {
  const [y, m, d] = parseDay(day);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Décalage (ms) entre l'heure locale du fuseau et UTC, à l'instant donné. */
export function timeZoneOffsetMs(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/** Convertit une heure murale ("2026-12-24" à "18:30" à Paris) en instant UTC (ms). "24:00" = minuit suivant. */
export function zonedTimeToUtcMs(day: string, hhmm: string, timeZone: string): number {
  const [y, m, d] = parseDay(day);
  const [h, min] = hhmm.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, min);
  const first = guess - timeZoneOffsetMs(guess, timeZone);
  // Deuxième passe pour les changements d'heure (DST).
  return guess - timeZoneOffsetMs(first, timeZone);
}

/** Jour civil ("YYYY-MM-DD") d'un instant dans un fuseau. */
export function utcMsToZonedDay(utcMs: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Aujourd'hui dans un fuseau. */
export function todayIn(timeZone: string): string {
  return utcMsToZonedDay(Date.now(), timeZone);
}

const frLong = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const frShort = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

function dayToDate(day: string): Date {
  const [y, m, d] = parseDay(day);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

/** "samedi 26 décembre" */
export function formatDayLong(day: string): string {
  return frLong.format(dayToDate(day));
}

/** "sam. 26 déc." */
export function formatDayShort(day: string): string {
  return frShort.format(dayToDate(day));
}

/** "samedi 26 décembre" ou "du samedi 26 au dimanche 27 décembre" */
export function formatRange(dates: string[]): string {
  if (dates.length === 0) return "";
  if (dates.length === 1) return formatDayLong(dates[0]);
  return `du ${formatDayLong(dates[0])} au ${formatDayLong(dates[dates.length - 1])}`;
}

export const WEEKDAY_LABELS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
