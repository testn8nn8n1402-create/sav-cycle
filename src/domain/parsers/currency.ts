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
  ['AU$', 'AUD'],
  ['NZ$', 'NZD'],
  ['$US', 'USD'],
  ['$CA', 'CAD'],
  ['FR', 'CHF'],
  ['FR.', 'CHF'],
  ['SFR', 'CHF'],
  ['SFR.', 'CHF'],
  ['CHF.', 'CHF'],
]);

/** "$" alone is used by USD, CAD, AUD, NZD, MXN…: never guessed. */
export const DOLLAR_SIGN = '$';
const AMBIGUOUS = new Set([DOLLAR_SIGN]);

/** Currencies written with a bare "$" in their home market. */
const DOLLAR_CURRENCIES = new Set(['USD', 'CAD', 'AUD', 'NZD', 'SGD', 'HKD', 'MXN']);

/** True when an amount written with a bare "$" ("$9.12") can be in this currency. */
export function acceptsDollarSign(code: string): boolean {
  return DOLLAR_CURRENCIES.has(code);
}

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
  const upper = trimmed.toUpperCase().replace(/\s+/g, '');
  if (AMBIGUOUS.has(upper)) return { kind: 'ambiguous', raw: trimmed };
  const mapped = SYMBOLS.get(upper);
  if (mapped) return { kind: 'ok', code: mapped };
  if (/^[A-Z]{3}$/.test(upper)) {
    const known = knownIsoCodes();
    if (known === null || known.has(upper)) return { kind: 'ok', code: upper };
  }
  return { kind: 'invalid', raw: trimmed };
}

/** Codes too close to ordinary header words to be read as a currency ("ALL charges"). */
const HEADER_FALSE_FRIENDS = new Set(['ALL']);

/**
 * The currency named in a column header, when it names exactly one: "Betrag CHF",
 * "Montant HT (€)", "Amount (USD)". Only symbols and upper-case ISO codes count, so ordinary
 * words are not mistaken for codes; a bare "$" names no currency.
 */
export function currencyInHeader(header: string): string | null {
  const found = new Set<string>();
  for (const token of header.match(/US\$|CA\$|[€£]|\b[A-Z]{3}\b/g) ?? []) {
    if (HEADER_FALSE_FRIENDS.has(token)) continue;
    const parsed = normalizeCurrency(token);
    if (parsed.kind === 'ok') found.add(parsed.code);
  }
  return found.size === 1 ? ([...found][0] ?? null) : null;
}

export function isValidCurrencyCode(code: string): boolean {
  const result = normalizeCurrency(code);
  return result.kind === 'ok' && result.code === code.trim().toUpperCase();
}
