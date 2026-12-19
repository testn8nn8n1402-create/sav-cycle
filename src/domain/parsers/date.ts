import { unwrapSpreadsheetText } from './identifiers';

/** Order of day and month in ambiguous numeric dates such as 03/04/2026. */
export type DayMonthOrder = 'dmy' | 'mdy';

export type DateParseResult = { kind: 'empty' } | { kind: 'ok'; iso: string } | { kind: 'invalid' };

const MONTHS = new Map<string, number>([
  // English
  ['jan', 1], ['january', 1], ['feb', 2], ['february', 2], ['mar', 3], ['march', 3], ['apr', 4], ['april', 4],
  ['may', 5], ['jun', 6], ['june', 6], ['jul', 7], ['july', 7], ['aug', 8], ['august', 8], ['sep', 9], ['sept', 9],
  ['september', 9], ['oct', 10], ['october', 10], ['nov', 11], ['november', 11], ['dec', 12], ['december', 12],
  // French
  ['janv', 1], ['janvier', 1], ['fevr', 2], ['fev', 2], ['fevrier', 2], ['mars', 3], ['avr', 4], ['avril', 4],
  ['mai', 5], ['juin', 6], ['juil', 7], ['juillet', 7], ['aout', 8], ['septembre', 9], ['octobre', 10],
  ['novembre', 11], ['decembre', 12],
  // German
  ['januar', 1], ['februar', 2], ['marz', 3], ['maerz', 3], ['juni', 6], ['juli', 7], ['okt', 10], ['oktober', 10],
  ['dez', 12], ['dezember', 12],
]);

const MIN_YEAR = 1990;
const MAX_YEAR = 2100;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function toIso(year: number, month: number, day: number): string | null {
  if (year < MIN_YEAR || year > MAX_YEAR) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

function expandYear(y: string): number {
  const n = Number(y);
  if (y.length === 4) return n;
  return n < 70 ? 2000 + n : 1900 + n;
}

function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Excel serial date (1900 system): 46000 → 2025-12-09. Only plausible ranges are accepted. */
function fromExcelSerial(serial: number): string | null {
  if (serial < 32874 /* 1990-01-01 */ || serial > 73051 /* 2100-01-01 */) return null;
  const ms = Date.UTC(1899, 11, 30) + Math.floor(serial) * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Parses a date cell and returns an ISO date (YYYY-MM-DD). Times and time zones are ignored:
 * the calendar date is taken as written, so results never depend on the browser's time zone.
 */
export function parseDate(raw: string, order: DayMonthOrder): DateParseResult {
  const s = unwrapSpreadsheetText(raw).trim();
  if (s === '') return { kind: 'empty' };

  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:$|[T\s,])/.exec(s);
  if (m) {
    const iso = toIso(Number(m[1]), Number(m[2]), Number(m[3]));
    return iso ? { kind: 'ok', iso } : { kind: 'invalid' };
  }

  m = /^(\d{4})(\d{2})(\d{2})$/.exec(s);
  if (m) {
    const iso = toIso(Number(m[1]), Number(m[2]), Number(m[3]));
    return iso ? { kind: 'ok', iso } : { kind: 'invalid' };
  }

  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:$|[T\s,])/.exec(s);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const year = expandYear(m[3] ?? '');
    const iso = order === 'dmy' ? toIso(year, b, a) : toIso(year, a, b);
    return iso ? { kind: 'ok', iso } : { kind: 'invalid' };
  }

  m = /^(\d{5})(?:\.\d+)?$/.exec(s);
  if (m) {
    const iso = fromExcelSerial(Number(m[1]));
    return iso ? { kind: 'ok', iso } : { kind: 'invalid' };
  }

  const normalized = stripAccents(s.toLowerCase()).replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  // "15 sept. 2026", "15. September 2026", "15 septembre 2026"
  m = /^(\d{1,2})\.?\s?([a-z]+)\.?\s(\d{4})\b/.exec(normalized);
  if (m) {
    const month = MONTHS.get(m[2] ?? '');
    const iso = month ? toIso(Number(m[3]), month, Number(m[1])) : null;
    return iso ? { kind: 'ok', iso } : { kind: 'invalid' };
  }
  // "Sep 15 2026", "September 15, 2026"
  m = /^([a-z]+)\.?\s(\d{1,2})\s(\d{4})\b/.exec(normalized);
  if (m) {
    const month = MONTHS.get(m[1] ?? '');
    const iso = month ? toIso(Number(m[3]), month, Number(m[2])) : null;
    return iso ? { kind: 'ok', iso } : { kind: 'invalid' };
  }

  return { kind: 'invalid' };
}

export interface DateOrderDetection {
  order: DayMonthOrder;
  /** True when numeric dates exist but none of them tells day and month apart. */
  ambiguous: boolean;
  /** True when some values can only be day-first and others only month-first. */
  inconsistent: boolean;
}

/** Infers day/month order from a column: a first number above 12 can only be a day, etc. */
export function detectDayMonthOrder(values: Iterable<string>, fallback: DayMonthOrder): DateOrderDetection {
  let dayFirst = 0;
  let monthFirst = 0;
  let numeric = 0;
  for (const raw of values) {
    const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:$|[T\s,])/.exec(unwrapSpreadsheetText(raw));
    if (!m) continue;
    numeric += 1;
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a > 12 && b <= 12) dayFirst += 1;
    else if (b > 12 && a <= 12) monthFirst += 1;
  }
  if (dayFirst === 0 && monthFirst === 0) {
    return { order: fallback, ambiguous: numeric > 0, inconsistent: false };
  }
  return {
    order: dayFirst >= monthFirst ? 'dmy' : 'mdy',
    ambiguous: false,
    inconsistent: dayFirst > 0 && monthFirst > 0,
  };
}

/** Adds days to an ISO date (UTC arithmetic, no time zone effects). */
export function addDaysIso(iso: string, days: number): string {
  const [y, mo, d] = iso.split('-').map(Number);
  const ms = Date.UTC(y ?? 1970, (mo ?? 1) - 1, d ?? 1) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

/** "2026-09-15" → "2026-09". */
export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

/** ISO-8601 week key, e.g. "2026-W38". Weeks start on Monday; week 1 contains January 4th. */
export function isoWeekKey(iso: string): string {
  const [y, mo, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y ?? 1970, (mo ?? 1) - 1, d ?? 1));
  const dayOfWeek = date.getUTCDay() === 0 ? 7 : date.getUTCDay();
  // Thursday of the same ISO week decides the year.
  date.setUTCDate(date.getUTCDate() + 4 - dayOfWeek);
  const weekYear = date.getUTCFullYear();
  const yearStart = Date.UTC(weekYear, 0, 1);
  const week = Math.ceil(((date.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${weekYear}-W${pad(week)}`;
}

/** Monday of the ISO week containing the date. */
export function isoWeekStart(iso: string): string {
  const [y, mo, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y ?? 1970, (mo ?? 1) - 1, d ?? 1));
  const dayOfWeek = date.getUTCDay() === 0 ? 7 : date.getUTCDay();
  date.setUTCDate(date.getUTCDate() - (dayOfWeek - 1));
  return date.toISOString().slice(0, 10);
}
