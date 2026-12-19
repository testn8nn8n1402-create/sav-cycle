import { CHARGE_CATEGORIES, type ChargeCategory } from '../parsers/charge-category';
import type { AnalysisResult, CategoryAmounts } from '../types';

/** Shipping-cost categories shown in the cost composition (duties and VAT lines are not costs). */
export const COMPOSITION_CATEGORIES = CHARGE_CATEGORIES.filter(
  (category): category is Exclude<ChargeCategory, 'duties' | 'vat'> => category !== 'duties' && category !== 'vat',
);

export interface CompositionRow {
  carrier: string;
  lines: number;
  /** Positive charges by category (comparison basis). */
  charges: CategoryAmounts;
  /** Sum of credit lines (≤ 0). */
  credits: number;
  /** charges + credits: equals the carrier cost of the confirmed orders. */
  total: number;
}

/**
 * Cost composition by carrier for the confirmed orders of one currency: positive charges by
 * category, credits apart. Built from the matched lines themselves (exact, no allocation).
 */
export function costComposition(result: AnalysisResult, currency: string): CompositionRow[] {
  const confirmed = new Set(
    result.orders.filter((order) => order.status === 'confirmed' && order.currency === currency).map((order) => order.key),
  );
  const rows = new Map<string, CompositionRow>();
  for (const line of result.lines) {
    if (line.status !== 'matched' || line.orderKey === null || !confirmed.has(line.orderKey)) continue;
    if (!line.countsAsShippingCost || line.amount === null) continue;
    const row = rows.get(line.carrier) ?? {
      carrier: line.carrier,
      lines: 0,
      charges: Object.fromEntries(CHARGE_CATEGORIES.map((category) => [category, 0])) as CategoryAmounts,
      credits: 0,
      total: 0,
    };
    row.lines += 1;
    row.total += line.amount;
    if (line.amount >= 0) row.charges[line.category] += line.amount;
    else row.credits += line.amount;
    rows.set(line.carrier, row);
  }
  return [...rows.values()].sort((a, b) => b.total - a.total || a.carrier.localeCompare(b.carrier));
}
