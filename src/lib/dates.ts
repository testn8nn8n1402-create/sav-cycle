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

const frDayMonth = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
const frMonthYear = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

/** "19 décembre", "1er janvier" */
export function formatDayMonth(day: string): string {
  const text = frDayMonth.format(dayToDate(day));
  return text.replace(/^1 /, "1er ");
}

/** "décembre 2026" */
export function formatMonthYear(day: string): string {
  return frMonthYear.format(dayToDate(day));
}

/** "entre le 19 et le 30 décembre", "entre le 27 décembre et le 17 janvier" */
export function formatWindow(start: string, end: string): string {
  if (start === end) return `le ${formatDayMonth(start)}`;
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  const first = sameMonth ? formatDayMonth(start).split(" ")[0] : formatDayMonth(start);
  return `entre le ${first} et le ${formatDayMonth(end)}`;
}

function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const dayOfMonth = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(dayOfMonth).padStart(2, "0")}`;
}

const FIXED_HOLIDAYS: Record<string, string> = {
  "01-01": "Jour de l'an",
  "05-01": "Fête du travail",
  "05-08": "8 mai",
  "07-14": "14 juillet",
  "08-15": "Assomption",
  "11-01": "Toussaint",
  "11-11": "11 novembre",
  "12-25": "Noël",
};

/** Jour férié en France (comme sur un calendrier mural), sinon null. */
export function holidayName(day: string): string | null {
  const fixed = FIXED_HOLIDAYS[day.slice(5)];
  if (fixed) return fixed;
  const easter = easterSunday(Number(day.slice(0, 4)));
  if (day === addDays(easter, 1)) return "Lundi de Pâques";
  if (day === addDays(easter, 39)) return "Ascension";
  if (day === addDays(easter, 50)) return "Lundi de Pentecôte";
  return null;
}
