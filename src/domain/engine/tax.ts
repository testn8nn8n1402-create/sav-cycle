import { grossToNet, netToGross } from '../money';
import type { TaxSideSettings } from '../types';

export type ComparisonConversion =
  | { ok: true; value: number; converted: boolean; method: 'none' | 'tax_amount' | 'rate' }
  /** Not confirmable: `value` is the unconverted amount, usable for indicative figures only. */
  | { ok: false; value: number; reason: 'basis_unknown' | 'rate_missing' };

export function vatRateFor(side: TaxSideSettings, currency: string | null): number | null {
  if (currency) {
    const override = side.rateOverrides.find((entry) => entry.currency === currency);
    if (override) return override.rateBp;
  }
  return side.defaultRateBp;
}

/**
 * Brings an amount to the comparison basis.
 * 1. Same basis → unchanged.
 * 2. A tax amount from the same row is available → net = gross − tax, gross = net + tax.
 * 3. Otherwise the VAT rate of the currency (or the default rate) is applied, rounded to the cent.
 * Without a declared basis or a rate the value cannot be confirmed.
 */
export function toComparisonBasis(
  amount: number,
  taxAmount: number | null,
  currency: string | null,
  side: TaxSideSettings,
  target: 'net' | 'gross',
): ComparisonConversion {
  if (side.basis === 'unknown') return { ok: false, value: amount, reason: 'basis_unknown' };
  if (side.basis === target) return { ok: true, value: amount, converted: false, method: 'none' };
  if (taxAmount !== null) {
    const value = side.basis === 'gross' ? amount - taxAmount : amount + taxAmount;
    return { ok: true, value, converted: true, method: 'tax_amount' };
  }
  const rate = vatRateFor(side, currency);
  if (rate === null) return { ok: false, value: amount, reason: 'rate_missing' };
  const value = side.basis === 'gross' ? grossToNet(amount, rate) : netToGross(amount, rate);
  return { ok: true, value, converted: true, method: 'rate' };
}
