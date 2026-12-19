/**
 * Amount typed by the user in a form ("9.90", "9,90", "1'000.00", "1 000") → minor units.
 * Returns null unless it is a non-negative amount with at most two decimals (below 10 million).
 */
export function parseUserAmount(text: string): number | null {
  const cleaned = text.trim().replace(/[\s'’\u00a0\u202f]/g, '').replace(',', '.');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(cleaned)) return null;
  const [units = '0', cents = ''] = cleaned.split('.');
  return Number(units) * 100 + Number(cents.padEnd(2, '0'));
}
