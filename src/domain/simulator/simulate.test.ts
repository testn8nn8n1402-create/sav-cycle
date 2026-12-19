import { describe, expect, it } from 'vitest';
import { autoCarrierImport, autoOrdersImport } from '../auto-import';
import { parseCsvText, type RawTable } from '../csv/parse';
import { defaultAnalysisSettings, runAnalysis } from '../pipeline';
import type { AnalysisResult, AnalysisSettings, TaxSideSettings } from '../types';
import { niceStep, simulate, thresholdSweep } from './simulate';

function table(csv: string): RawTable {
  const parsed = parseCsvText(csv);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.table;
}

const NET: TaxSideSettings = { basis: 'net', defaultRateBp: null, rateOverrides: [] };

function analyze(settings: AnalysisSettings): AnalysisResult {
  // A: 50.00 basket, pays 7.90, costs 9.00 — B: 100.00, free, costs 9.00 — C: 30.00, pays 7.90, costs 6.00
  const orders = ['Order,Subtotal,Shipping,Currency', 'A1,50.00,7.90,CHF', 'B1,100.00,0.00,CHF', 'C1,30.00,7.90,CHF'].join('\n');
  const carrier = ['Reference,Amount,Currency', 'A1,9.00,CHF', 'B1,9.00,CHF', 'C1,6.00,CHF'].join('\n');
  return runAnalysis(autoOrdersImport(table(orders)).input, autoCarrierImport(table(carrier)).input, settings);
}

const netSettings: AnalysisSettings = { ...defaultAnalysisSettings(), tax: { comparisonBasis: 'net', orders: NET, carrier: NET } };

describe('shipping simulator (hand-computed)', () => {
  const result = analyze(netSettings);

  it('reproduces the confirmed totals with the current prices', () => {
    const outcome = simulate(result, 'CHF', { fee: { mode: 'current' }, freeShippingThreshold: null });
    const summary = result.currencies[0];
    expect(outcome).toMatchObject({
      orders: 3,
      charged: summary?.confirmed.charged,
      cost: summary?.confirmed.cost,
      uncovered: summary?.confirmed.uncovered,
      net: summary?.confirmed.net,
    });
    // 790 + 0 + 790 = 1580 ; 900 + 900 + 600 = 2400 ; uncovered 110 + 900 + 0 = 1010
    expect(outcome).toMatchObject({ charged: 1580, cost: 2400, uncovered: 1010, net: -820, freeShippingOrders: 1 });
  });

  it('applies a flat fee', () => {
    const outcome = simulate(result, 'CHF', { fee: { mode: 'flat', amount: 990 }, freeShippingThreshold: null });
    expect(outcome).toMatchObject({ charged: 2970, cost: 2400, uncovered: 0, net: 570, freeShippingOrders: 0 });
    expect(outcome.coverageRate).toBeCloseTo(2970 / 2400);
  });

  it('applies a free-shipping threshold on the subtotal', () => {
    const outcome = simulate(result, 'CHF', { fee: { mode: 'flat', amount: 990 }, freeShippingThreshold: 8000 });
    expect(outcome).toMatchObject({ charged: 1980, uncovered: 900, net: -420, freeShippingOrders: 1 });
    const lower = simulate(result, 'CHF', { fee: { mode: 'flat', amount: 990 }, freeShippingThreshold: 5000 });
    expect(lower).toMatchObject({ charged: 990, freeShippingOrders: 2 });
  });

  it('sweeps thresholds from everything free to nothing free', () => {
    const points = thresholdSweep(result, 'CHF', { mode: 'flat', amount: 990 });
    expect(points[0]).toMatchObject({ threshold: 0, charged: 0, freeShippingOrders: 3 });
    expect(points.at(-1)).toMatchObject({ charged: 2970, freeShippingOrders: 0 });
    for (let i = 1; i < points.length; i += 1) expect(points[i]!.threshold).toBeGreaterThan(points[i - 1]!.threshold);
  });

  it('converts a flat fee typed VAT included to the comparison basis', () => {
    const gross: AnalysisSettings = {
      ...netSettings,
      tax: { ...netSettings.tax, orders: { basis: 'gross', defaultRateBp: 810, rateOverrides: [] } },
    };
    const outcome = simulate(analyze(gross), 'CHF', { fee: { mode: 'flat', amount: 1081 }, freeShippingThreshold: null });
    expect(outcome.charged).toBe(3 * 1000); // 10.81 incl. 8.1 % VAT = 10.00 net
    const noRate = { ...gross, tax: { ...gross.tax, orders: { basis: 'gross' as const, defaultRateBp: null, rateOverrides: [] } } };
    expect(simulate(analyze(noRate), 'CHF', { fee: { mode: 'flat', amount: 1081 }, freeShippingThreshold: null }).orders).toBe(0);
  });

  it('chooses round threshold steps', () => {
    expect(niceStep(10000)).toBe(500);
    expect(niceStep(37000)).toBe(2000);
    expect(niceStep(50)).toBe(100);
  });
});
