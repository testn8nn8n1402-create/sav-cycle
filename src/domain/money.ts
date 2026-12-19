/**
 * Money arithmetic.
 *
 * Every amount handled by the engine is an integer number of minor units
 * (1/100 of the currency unit: centimes, cents, Rappen…). Integers keep sums exact
 * and deterministic; floating-point numbers are never used for money.
 */

/** Minor units per currency unit. */
export const MINOR_PER_UNIT = 100;

/** Largest absolute amount accepted on a single line: 100 million currency units. */
export const MAX_ABS_AMOUNT_MINOR = 10_000_000_000;

/** VAT rates are expressed in basis points: 8.1 % = 810, 20 % = 2000. */
export const BASIS_POINTS_PER_UNIT = 10_000;

/**
 * Integer division rounded half away from zero.
 * Both arguments must be safe integers and the denominator must not be zero.
 */
export function divRoundHalfAwayFromZero(numerator: number, denominator: number): number {
  if (denominator === 0) throw new RangeError('Division by zero');
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator)) {
    throw new RangeError('divRoundHalfAwayFromZero expects safe integers');
  }
  const negative = numerator < 0 !== denominator < 0;
  const n = Math.abs(numerator);
  const d = Math.abs(denominator);
  let quotient = Math.floor(n / d);
  let remainder = n - quotient * d;
  // Guard against floating-point drift in the division above.
  while (remainder < 0) {
    quotient -= 1;
    remainder += d;
  }
  while (remainder >= d) {
    quotient += 1;
    remainder -= d;
  }
  const rounded = remainder * 2 >= d ? quotient + 1 : quotient;
  return negative ? -rounded : rounded;
}

/** Converts a VAT-inclusive amount to its VAT-exclusive value. */
export function grossToNet(gross: number, rateBasisPoints: number): number {
  return divRoundHalfAwayFromZero(gross * BASIS_POINTS_PER_UNIT, BASIS_POINTS_PER_UNIT + rateBasisPoints);
}

/** Converts a VAT-exclusive amount to its VAT-inclusive value. */
export function netToGross(net: number, rateBasisPoints: number): number {
  return divRoundHalfAwayFromZero(net * (BASIS_POINTS_PER_UNIT + rateBasisPoints), BASIS_POINTS_PER_UNIT);
}

export function sumMinor(values: readonly number[]): number {
  let total = 0;
  for (const value of values) total += value;
  return total;
}

/** Ratio helper returning null when the denominator is not strictly positive. */
export function safeRatio(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return numerator / denominator;
}

/**
 * Formats minor units as a plain decimal string without thousands separators,
 * e.g. -1234 → "-12.34" (or "-12,34" with a comma). Used for CSV exports.
 */
export function formatMinorPlain(minor: number, decimalSeparator: '.' | ',' = '.'): string {
  const negative = minor < 0;
  const abs = Math.abs(minor);
  const units = Math.floor(abs / MINOR_PER_UNIT);
  const cents = abs - units * MINOR_PER_UNIT;
  return `${negative ? '-' : ''}${units}${decimalSeparator}${String(cents).padStart(2, '0')}`;
}

/** Convenience for tests and fixtures: 12.5 → 1250. Only for literal values written in code. */
export function toMinor(units: number): number {
  return Math.round(units * MINOR_PER_UNIT);
}

/**
 * Parses a VAT rate typed by a user ("8.1", "8,1 %", "20") into basis points.
 * Returns null when the value is not a rate between 0 and 100 % with at most 2 decimals.
 */
export function parseRateToBasisPoints(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s|%/g, '').replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(cleaned)) return null;
  const [intPart = '0', fracPart = ''] = cleaned.split('.');
  const bp = Number(intPart) * 100 + Number(fracPart.padEnd(2, '0'));
  if (bp > BASIS_POINTS_PER_UNIT) return null;
  return bp;
}

export function formatBasisPoints(bp: number): string {
  const units = Math.floor(bp / 100);
  const rest = bp % 100;
  if (rest === 0) return String(units);
  return `${units}.${String(rest).padStart(2, '0').replace(/0$/, '')}`;
}
