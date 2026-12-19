import { safeRatio } from '../money';
import { toComparisonBasis } from '../engine/tax';
import type { AnalysisResult, OrderResult } from '../types';

/**
 * Shipping-price simulator on historical orders.
 *
 * It re-prices the confirmed orders of one currency with other rules and compares the result with
 * the same historical carrier costs. Volumes, baskets and customer behaviour are kept unchanged:
 * the simulation does NOT predict how customers would react (conversion, basket size, churn).
 */

export type FeeRule =
  /** Keep what each customer actually paid. */
  | { mode: 'current' }
  /** Same fee for every order, in the tax basis of the orders file (as shown to customers). */
  | { mode: 'flat'; amount: number };

export interface ShippingScenario {
  fee: FeeRule;
  /** Orders whose merchandise subtotal reaches this amount ship for free (orders-file values). */
  freeShippingThreshold: number | null;
}

export interface ScenarioOutcome {
  orders: number;
  charged: number;
  cost: number;
  uncovered: number;
  net: number;
  coverageRate: number | null;
  uncoveredShare: number | null;
  freeShippingOrders: number;
  /** Orders without a usable subtotal: the threshold cannot apply, they keep paying the fee. */
  ordersWithoutSubtotal: number;
  /** True when a flat fee could not be converted to the comparison basis (missing VAT rate). */
  conversionUnavailable: boolean;
}

export function simulationBase(result: AnalysisResult, currency: string): OrderResult[] {
  return result.orders.filter(
    (order) => order.status === 'confirmed' && order.currency === currency && order.cost !== null && order.charged !== null,
  );
}

export function simulate(result: AnalysisResult, currency: string, scenario: ShippingScenario): ScenarioOutcome {
  const orders = simulationBase(result, currency);
  const { tax } = result.settings;

  let flatFee: number | null = null;
  let conversionUnavailable = false;
  if (scenario.fee.mode === 'flat') {
    const conversion = toComparisonBasis(scenario.fee.amount, null, currency, tax.orders, tax.comparisonBasis);
    if (conversion.ok) flatFee = conversion.value;
    else conversionUnavailable = true;
  }

  const outcome: ScenarioOutcome = {
    orders: orders.length,
    charged: 0,
    cost: 0,
    uncovered: 0,
    net: 0,
    coverageRate: null,
    uncoveredShare: null,
    freeShippingOrders: 0,
    ordersWithoutSubtotal: 0,
    conversionUnavailable,
  };

  for (const order of orders) {
    const cost = order.cost ?? 0;
    let fee = scenario.fee.mode === 'current' ? (order.charged ?? 0) : (flatFee ?? order.charged ?? 0);
    if (scenario.freeShippingThreshold !== null) {
      if (order.subtotal === null) outcome.ordersWithoutSubtotal += 1;
      else if (order.subtotal >= scenario.freeShippingThreshold) fee = 0;
    }
    if (fee === 0) outcome.freeShippingOrders += 1;
    outcome.charged += fee;
    outcome.cost += cost;
    outcome.uncovered += Math.max(0, cost - fee);
  }
  outcome.net = outcome.charged - outcome.cost;
  outcome.coverageRate = safeRatio(outcome.charged, outcome.cost);
  outcome.uncoveredShare = safeRatio(outcome.uncovered, outcome.cost);
  return outcome;
}

/** Rounded step for the threshold sweep: 1, 2, 5, 10, 20, 50… currency units (in minor units). */
export function niceStep(rangeMinor: number, targetSteps = 20): number {
  const raw = Math.max(1, rangeMinor / targetSteps);
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  for (const factor of [1, 2, 5, 10]) {
    const step = factor * magnitude;
    if (step >= raw) return Math.max(100, Math.round(step / 100) * 100);
  }
  return Math.max(100, Math.round((10 * magnitude) / 100) * 100);
}

export interface ThresholdPoint {
  threshold: number;
  net: number;
  uncovered: number;
  charged: number;
  freeShippingOrders: number;
}

/** Net shipping result for a range of free-shipping thresholds, with the same fee rule. */
export function thresholdSweep(result: AnalysisResult, currency: string, fee: FeeRule): ThresholdPoint[] {
  const orders = simulationBase(result, currency);
  const subtotals = orders.map((order) => order.subtotal).filter((s): s is number => s !== null);
  if (subtotals.length === 0) return [];
  const max = Math.max(...subtotals);
  const step = niceStep(max);
  const points: ThresholdPoint[] = [];
  for (let threshold = 0; threshold <= max + step; threshold += step) {
    const outcome = simulate(result, currency, { fee, freeShippingThreshold: threshold });
    points.push({ threshold, net: outcome.net, uncovered: outcome.uncovered, charged: outcome.charged, freeShippingOrders: outcome.freeShippingOrders });
  }
  return points;
}
