export type CurrencyParseResult =
  | { kind: 'empty' }
  | { kind: 'ok'; code: string }
  | { kind: 'ambiguous'; raw: string }
  | { kind: 'invalid'; raw: string };

const SYMBOLS = new Map<string, string>([
  ['€', 'EUR'],
  ['EURO', 'EUR'],
  ['EUROS', 'EUR'],
  ['£', 'GBP'],
  ['¥', 'JPY'],
  ['US$', 'USD'],
  ['CA$', 'CAD'],
  ['C$', 'CAD'],
  ['A$', 'AUD'],
  ['FR', 'CHF'],
  ['FR.', 'CHF'],
  ['SFR', 'CHF'],
  ['SFR.', 'CHF'],
  ['CHF.', 'CHF'],
]);

/** "$" alone is used by USD, CAD, AUD, NZD, MXN…: never guessed. */
const AMBIGUOUS = new Set(['$']);

let isoCodes: Set<string> | null | undefined;

function knownIsoCodes(): Set<string> | null {
  if (isoCodes !== undefined) return isoCodes;
  try {
    const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
    isoCodes = intl.supportedValuesOf ? new Set(intl.supportedValuesOf('currency')) : null;
  } catch {
    isoCodes = null;
  }
  return isoCodes;
}

/** Normalizes a currency cell ("chf", "€", "Fr.", "EUR") to an ISO 4217 code. */
export function normalizeCurrency(raw: string): CurrencyParseResult {
  const trimmed = raw.trim();
  if (trimmed === '') return { kind: 'empty' };
  const upper = trimmed.toUpperCase();
  if (AMBIGUOUS.has(upper)) return { kind: 'ambiguous', raw: trimmed };
  const mapped = SYMBOLS.get(upper);
  if (mapped) return { kind: 'ok', code: mapped };
  if (/^[A-Z]{3}$/.test(upper)) {
    const known = knownIsoCodes();
    if (known === null || known.has(upper)) return { kind: 'ok', code: upper };
  }
  return { kind: 'invalid', raw: trimmed };
}

export function isValidCurrencyCode(code: string): boolean {
  const result = normalizeCurrency(code);
  return result.kind === 'ok' && result.code === code.trim().toUpperCase();
}
