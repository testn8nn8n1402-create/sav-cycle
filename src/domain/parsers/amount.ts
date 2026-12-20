import { MAX_ABS_AMOUNT_MINOR } from '../money';
import { DOLLAR_SIGN, normalizeCurrency } from './currency';
import { unwrapSpreadsheetText } from './identifiers';

export type DecimalSeparator = 'dot' | 'comma';

export type AmountParseResult =
  | { kind: 'empty' }
  | {
      kind: 'ok';
      /** Signed integer amount in minor units. */
      value: number;
      /** ISO currency code found inside the cell ("CHF 12.50", "12,50 €"), if any. */
      currencyHint: string | null;
      /**
       * Present when the cell holds a bare "$" ("$9.12"): a dollar currency, without saying which.
       * The row's currency decides whether the amount is accepted (see resolveCurrency).
       */
      dollarSign?: true;
      /** True when more than two decimals were present and the value was rounded. */
      rounded: boolean;
    }
  | { kind: 'invalid'; reason: 'format' | 'too_large' | 'currency' };

// Whitespace used as thousands separator: space, no-break space, narrow no-break space, thin space.
const SPACES = /[\s\u00a0\u202f\u2009]/g;
// Apostrophes used as thousands separator in Switzerland: 1'234.50 / 1’234.50.
const APOSTROPHES = /['’ʼ]/g;
const CURRENCY_TOKENS = /(?:US\$|CA\$|AU\$|NZ\$|A\$|C\$|\$\s?(?:US|CA)\b|[A-Za-z]+\.?|[€£$¥])/g;

/**
 * Parses an amount cell into integer minor units.
 *
 * Supported: "12.50", "12,50", "1'234.50", "1 234,50", "1,234.50", "CHF 12.50", "12,50 €", "$9.12",
 * "-12.50", "(12.50)", "12.50-", "−12.50" (unicode minus), Excel text wrappers (="12.50", '12.50).
 * The decimal separator must be given (see {@link detectDecimalSeparator}) so that
 * "1,250" is never silently read as 1.25 in one row and 1250 in another.
 */
export function parseAmount(raw: string, decimal: DecimalSeparator): AmountParseResult {
  let s = unwrapSpreadsheetText(raw).trim();
  if (s === '') return { kind: 'empty' };

  // Currency token(s) can appear before or after the number.
  let currencyHint: string | null = null;
  let dollarSign = false;
  const tokens = s.match(CURRENCY_TOKENS) ?? [];
  if (tokens.length > 1) return { kind: 'invalid', reason: 'format' };
  if (tokens.length === 1) {
    const token = tokens[0] ?? '';
    const currency = normalizeCurrency(token);
    if (currency.kind === 'ok') currencyHint = currency.code;
    else if (token === DOLLAR_SIGN) dollarSign = true;
    else {
      const looksLikeCurrency = /^(?:[A-Za-z]{3}|[€£¥])$/.test(token);
      return { kind: 'invalid', reason: looksLikeCurrency ? 'currency' : 'format' };
    }
    s = s.replace(token, '');
  }

  s = s.replace(SPACES, '').replace(APOSTROPHES, '').replace(/\u2212/g, '-');

  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  } else if (s.endsWith('-')) {
    negative = !negative;
    s = s.slice(0, -1);
  }
  if (s === '' || !/^[\d.,]+$/.test(s)) return { kind: 'invalid', reason: 'format' };

  const decimalChar = decimal === 'dot' ? '.' : ',';
  const thousandsChar = decimal === 'dot' ? ',' : '.';
  const parts = s.split(decimalChar);
  if (parts.length > 2) return { kind: 'invalid', reason: 'format' };
  const intPartRaw = parts[0] ?? '';
  const fracPart = parts[1] ?? '';
  if (fracPart.includes(thousandsChar)) return { kind: 'invalid', reason: 'format' };
  if (parts.length === 2 && fracPart === '' && intPartRaw === '') return { kind: 'invalid', reason: 'format' };

  let intDigits: string;
  if (intPartRaw.includes(thousandsChar)) {
    const grouping = new RegExp(`^\\d{1,3}(?:\\${thousandsChar}\\d{3})+$`);
    if (!grouping.test(intPartRaw)) return { kind: 'invalid', reason: 'format' };
    intDigits = intPartRaw.split(thousandsChar).join('');
  } else {
    if (intPartRaw !== '' && !/^\d+$/.test(intPartRaw)) return { kind: 'invalid', reason: 'format' };
    intDigits = intPartRaw === '' ? '0' : intPartRaw;
  }
  if (!/^\d*$/.test(fracPart)) return { kind: 'invalid', reason: 'format' };
  if (intDigits.replace(/^0+/, '').length > 12) return { kind: 'invalid', reason: 'too_large' };

  const firstTwo = (fracPart + '00').slice(0, 2);
  const rest = fracPart.slice(2);
  let magnitude = Number(intDigits) * 100 + Number(firstTwo);
  // Round half away from zero on the magnitude (the sign is applied afterwards).
  if (rest.length > 0 && rest.charCodeAt(0) >= 53 /* '5' */) magnitude += 1;
  const rounded = /[1-9]/.test(rest);

  if (magnitude > MAX_ABS_AMOUNT_MINOR) return { kind: 'invalid', reason: 'too_large' };
  const value = negative && magnitude !== 0 ? -magnitude : magnitude;
  return dollarSign ? { kind: 'ok', value, currencyHint, dollarSign: true, rounded } : { kind: 'ok', value, currencyHint, rounded };
}

export interface DecimalDetection {
  separator: DecimalSeparator;
  /** Number of values that clearly indicated each separator. */
  evidence: { dot: number; comma: number };
  /** True when no value was conclusive and the fallback was used. */
  usedFallback: boolean;
}

/**
 * Detects the decimal separator of a column from its values.
 * A value votes for a separator only when it is unambiguous ("12,50" → comma, "1,234.50" → dot);
 * "1,234" or "1.234" alone are ambiguous and do not vote.
 */
export function detectDecimalSeparator(values: Iterable<string>, fallback: DecimalSeparator): DecimalDetection {
  const evidence = { dot: 0, comma: 0 };
  for (const raw of values) {
    const s = unwrapSpreadsheetText(raw)
      .replace(CURRENCY_TOKENS, '')
      .replace(SPACES, '')
      .replace(APOSTROPHES, '')
      .replace(/[()+\-\u2212]/g, '');
    if (s === '' || !/^[\d.,]+$/.test(s)) continue;
    const lastDot = s.lastIndexOf('.');
    const lastComma = s.lastIndexOf(',');
    if (lastDot >= 0 && lastComma >= 0) {
      if (lastDot > lastComma) evidence.dot += 1;
      else evidence.comma += 1;
      continue;
    }
    const sep = lastDot >= 0 ? '.' : lastComma >= 0 ? ',' : null;
    if (sep === null) continue;
    const occurrences = s.split(sep).length - 1;
    const decimals = s.length - s.lastIndexOf(sep) - 1;
    if (occurrences > 1) {
      // "1.234.567" → the repeated character is a thousands separator.
      if (sep === '.') evidence.comma += 1;
      else evidence.dot += 1;
    } else if (decimals === 1 || decimals === 2 || decimals >= 4) {
      if (sep === '.') evidence.dot += 1;
      else evidence.comma += 1;
    }
    // Exactly three digits after a single separator is ambiguous: no vote.
  }
  if (evidence.dot === 0 && evidence.comma === 0) {
    return { separator: fallback, evidence, usedFallback: true };
  }
  const separator: DecimalSeparator =
    evidence.comma > evidence.dot ? 'comma' : evidence.dot > evidence.comma ? 'dot' : fallback;
  return { separator, evidence, usedFallback: false };
}
