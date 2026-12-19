/** Locale-aware formatting of amounts (minor units), ratios, counts and dates. */

export type Lang = 'fr' | 'en';
export const LANGS: readonly Lang[] = ['fr', 'en'];

/** Number and date conventions used for each interface language. */
export const LOCALE_OF: Record<Lang, string> = { fr: 'fr-CH', en: 'en-GB' };

export interface Formatter {
  lang: Lang;
  locale: string;
  /** 1234 → "12.34 CHF" (fr) / "CHF 12.34" (en). Null → "—". */
  money: (minor: number | null | undefined, currency: string | null | undefined) => string;
  /** Signed money: "+1.20 CHF" / "−3.40 CHF". */
  signedMoney: (minor: number | null | undefined, currency: string | null | undefined) => string;
  /** Short money for chart axes: "1,2 k CHF". */
  compactMoney: (minor: number, currency: string) => string;
  /** 790 → "7.90" (no currency, for values whose currency is unknown). */
  amount: (minor: number | null | undefined) => string;
  percent: (ratio: number | null | undefined, digits?: number) => string;
  /** Difference between two ratios, in percentage points: "+3,2 pts" (fr) / "+3.2 pp" (en). */
  pointsDiff: (ratioDifference: number) => string;
  count: (n: number) => string;
  date: (iso: string | null | undefined) => string;
  /** "2026-09" → "sept. 2026". */
  month: (period: string) => string;
  /** ISO week → "S38 · 14.09" / "W38 · 14/09". */
  week: (period: string, start: string) => string;
  list: (items: ReadonlyArray<string | number>) => string;
  /** Label separator: " : " in French typography, ": " in English. */
  colon: string;
}

const DASH = '—';
const MINUS = '\u2212';

/** Intl writes negative numbers with a hyphen-minus; the interface uses the typographic minus sign everywhere. */
const typographicMinus = (text: string) => text.replace('-', MINUS);

export function createFormatter(lang: Lang): Formatter {
  const locale = LOCALE_OF[lang];
  const currencyFormats = new Map<string, Intl.NumberFormat>();
  const compactFormats = new Map<string, Intl.NumberFormat>();
  const currencyFormat = (currency: string) => {
    let format = currencyFormats.get(currency);
    if (!format) {
      try {
        format = new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 });
      } catch {
        format = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      }
      currencyFormats.set(currency, format);
    }
    return format;
  };
  const plain = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const integer = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const oneDecimal = new Intl.NumberFormat(locale, { minimumFractionDigits: 0, maximumFractionDigits: 1 });
  const dayFormat = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
  const monthFormat = new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric', timeZone: 'UTC' });
  const shortDay = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
  const listFormat = new Intl.ListFormat(locale, { style: 'short', type: 'conjunction' });
  const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

  const money: Formatter['money'] = (minor, currency) => {
    if (minor === null || minor === undefined || !Number.isFinite(minor)) return DASH;
    if (!currency) return typographicMinus(plain.format(minor / 100));
    return typographicMinus(currencyFormat(currency).format(minor / 100));
  };

  return {
    lang,
    locale,
    money,
    signedMoney: (minor, currency) => {
      if (minor === null || minor === undefined || !Number.isFinite(minor)) return DASH;
      const text = money(Math.abs(minor), currency);
      return minor > 0 ? `+${text}` : minor < 0 ? `−${text}` : text;
    },
    compactMoney: (minor, currency) => {
      let format = compactFormats.get(currency);
      if (!format) {
        try {
          format = new Intl.NumberFormat(locale, { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 });
        } catch {
          format = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
        }
        compactFormats.set(currency, format);
      }
      return typographicMinus(format.format(minor / 100));
    },
    amount: (minor) => (minor === null || minor === undefined || !Number.isFinite(minor) ? DASH : typographicMinus(plain.format(minor / 100))),
    percent: (ratio, digits = 1) => {
      if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) return DASH;
      return typographicMinus(new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 0, maximumFractionDigits: digits }).format(ratio));
    },
    pointsDiff: (ratioDifference) => {
      if (!Number.isFinite(ratioDifference)) return DASH;
      const points = Math.round(ratioDifference * 1000) / 10;
      const text = `${oneDecimal.format(Math.abs(points))}\u00a0${lang === 'fr' ? 'pts' : 'pp'}`;
      return points > 0 ? `+${text}` : points < 0 ? `${MINUS}${text}` : text;
    },
    count: (n) => integer.format(n),
    date: (iso) => (iso ? dayFormat.format(toDate(iso)) : DASH),
    month: (period) => monthFormat.format(toDate(`${period}-01`)),
    week: (period, start) => `${lang === 'fr' ? 'S' : 'W'}${period.slice(-2)} · ${shortDay.format(toDate(start))}`,
    list: (items) => listFormat.format(items.map(String)),
    colon: lang === 'fr' ? '\u202f: ' : ': ',
  };
}
