import { safeRatio } from '../money';
import { CHARGE_CATEGORIES, isShippingCostCategory } from '../parsers/charge-category';
import { isoWeekKey, isoWeekStart, monthKey } from '../parsers/date';
import type {
  CarrierBreakdown,
  CarrierComposition,
  CarrierLineResult,
  CategoryAmounts,
  CurrencySummary,
  OrderResult,
  PeriodBreakdown,
} from '../types';

export function emptyCategoryAmounts(): CategoryAmounts {
  const amounts = {} as CategoryAmounts;
  for (const category of CHARGE_CATEGORIES) amounts[category] = 0;
  return amounts;
}

function periodBreakdown(
  orders: readonly OrderResult[],
  keyOf: (iso: string) => string,
  startOf: (iso: string) => string,
): PeriodBreakdown[] {
  const map = new Map<string, PeriodBreakdown>();
  for (const order of orders) {
    if (order.date === null || order.charged === null || order.cost === null) continue;
    const period = keyOf(order.date);
    const entry = map.get(period) ?? { period, start: startOf(order.date), orders: 0, charged: 0, cost: 0, uncovered: 0, net: 0 };
    entry.orders += 1;
    entry.charged += order.charged;
    entry.cost += order.cost;
    entry.uncovered += order.uncovered;
    entry.net = entry.charged - entry.cost;
    map.set(period, entry);
  }
  return [...map.values()].sort((a, b) => a.start.localeCompare(b.start));
}

/** Per-currency totals. Only confirmed orders enter the confirmed figures. */
export function summarizeCurrency(
  currency: string,
  orders: readonly OrderResult[],
  lines: readonly CarrierLineResult[],
): CurrencySummary {
  const inCurrency = orders.filter((order) => order.currency === currency);
  const confirmed = inCurrency.filter((order) => order.status === 'confirmed');
  const review = inCurrency.filter((order) => order.status === 'review');

  const totals = { charged: 0, cost: 0, uncovered: 0, surplus: 0, net: 0, ordersWithUncovered: 0, parcels: 0 };
  const costByCategory = emptyCategoryAmounts();
  const carrierMap = new Map<string, CarrierBreakdown>();
  for (const order of confirmed) {
    const charged = order.charged ?? 0;
    const cost = order.cost ?? 0;
    totals.charged += charged;
    totals.cost += cost;
    totals.uncovered += order.uncovered;
    totals.surplus += Math.max(0, charged - cost);
    if (order.uncovered > 0) totals.ordersWithUncovered += 1;
    totals.parcels += order.parcels ?? 0;
    for (const category of CHARGE_CATEGORIES) costByCategory[category] += order.costByCategory[category];

    const carrier = order.primaryCarrier ?? '—';
    const entry = carrierMap.get(carrier) ?? { carrier, orders: 0, charged: 0, cost: 0, uncovered: 0, net: 0 };
    entry.orders += 1;
    entry.charged += charged;
    entry.cost += cost;
    entry.uncovered += order.uncovered;
    entry.net = entry.charged - entry.cost;
    carrierMap.set(carrier, entry);
  }
  totals.net = totals.charged - totals.cost;

  // Cost composition by the carrier of each line (exact, no allocation).
  const confirmedKeys = new Set(confirmed.map((order) => order.key));
  const compositionMap = new Map<string, CarrierComposition>();
  for (const line of lines) {
    if (line.status !== 'matched' || line.orderKey === null || !confirmedKeys.has(line.orderKey)) continue;
    if (!line.countsAsShippingCost || line.amount === null) continue;
    const entry = compositionMap.get(line.carrier) ?? {
      carrier: line.carrier,
      lines: 0,
      total: 0,
      byCategory: emptyCategoryAmounts(),
      credits: 0,
    };
    entry.lines += 1;
    entry.total += line.amount;
    entry.byCategory[line.category] += line.amount;
    if (line.amount < 0) entry.credits += line.amount;
    compositionMap.set(line.carrier, entry);
  }

  let reviewCharged = 0;
  let reviewCost = 0;
  for (const order of review) {
    reviewCharged += order.charged ?? 0;
    reviewCost += order.cost ?? 0;
  }

  const unmatchedLines = { count: 0, amount: 0 };
  const excludedCharges = { duties: 0, vat: 0 };
  const orderCurrency = new Map(inCurrency.map((order) => [order.key, order.currency]));
  for (const line of lines) {
    if (line.status !== 'matched') {
      if (line.currency === currency) {
        unmatchedLines.count += 1;
        if (line.amount !== null && isShippingCostCategory(line.category)) unmatchedLines.amount += line.amount;
      }
      continue;
    }
    if (line.orderKey === null || orderCurrency.get(line.orderKey) !== currency || line.currency !== currency) continue;
    if (line.amount === null) continue;
    if (line.category === 'duties') excludedCharges.duties += line.amount;
    if (line.category === 'vat') excludedCharges.vat += line.amount;
  }

  return {
    currency,
    orders: {
      total: inCurrency.length,
      confirmed: confirmed.length,
      review: review.length,
      unmatched: inCurrency.filter((order) => order.status === 'unmatched').length,
      excluded: inCurrency.filter((order) => order.status === 'excluded').length,
    },
    confirmed: totals,
    uncoveredShare: safeRatio(totals.uncovered, totals.cost),
    coverageRate: safeRatio(totals.charged, totals.cost),
    review: { orders: review.length, charged: reviewCharged, cost: reviewCost },
    unmatchedLines,
    excludedCharges,
    costByCategory,
    byCarrier: [...carrierMap.values()].sort((a, b) => b.cost - a.cost || a.carrier.localeCompare(b.carrier)),
    composition: [...compositionMap.values()].sort((a, b) => b.total - a.total || a.carrier.localeCompare(b.carrier)),
    byMonth: periodBreakdown(confirmed, monthKey, (iso) => `${monthKey(iso)}-01`),
    byWeek: periodBreakdown(confirmed, isoWeekKey, isoWeekStart),
    undatedConfirmedOrders: confirmed.filter((order) => order.date === null).length,
  };
}
