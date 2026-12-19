import { describe, expect, it } from 'vitest';
import { autoCarrierImport, autoOrdersImport } from '../auto-import';
import { parseCsvText, type RawTable } from '../csv/parse';
import { buildDemoDataset, DEMO_SETTINGS } from '../demo/generate';
import { defaultAnalysisSettings, runAnalysis } from '../pipeline';
import type { TaxSideSettings } from '../types';
import { costComposition } from './composition';

function table(csv: string): RawTable {
  const parsed = parseCsvText(csv);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.table;
}

const NET: TaxSideSettings = { basis: 'net', defaultRateBp: null, rateOverrides: [] };

describe('cost composition', () => {
  it('separates positive charges by category from credits (hand-computed)', () => {
    const orders = autoOrdersImport(table('Name,Shipping,Currency\n#1,7.90,CHF\n#2,0.00,CHF\n')).input;
    const carrier = autoCarrierImport(
      table(
        [
          'Reference,Description,Amount,Currency',
          '#1,Base postage,8.90,CHF',
          '#1,Fuel surcharge,0.67,CHF',
          '#1,Remote area surcharge,5.80,CHF',
          '#1,Credit remote area surcharge,-5.80,CHF',
          '#2,Base postage,6.50,CHF',
          '#2,Return to sender,6.50,CHF',
        ].join('\n'),
      ),
      'TestCarrier',
    ).input;
    const result = runAnalysis(orders, carrier, { ...defaultAnalysisSettings(), tax: { comparisonBasis: 'net', orders: NET, carrier: NET } });
    expect(result.orders.map((order) => order.status)).toEqual(['confirmed', 'confirmed']);

    const [row] = costComposition(result, 'CHF');
    expect(row?.carrier).toBe('TestCarrier');
    expect(row?.lines).toBe(6);
    expect(row?.charges.base).toBe(890 + 650);
    expect(row?.charges.fuel).toBe(67);
    expect(row?.charges.surcharge).toBe(580);
    expect(row?.charges.return).toBe(650);
    expect(row?.credits).toBe(-580);
    expect(row?.total).toBe(890 + 67 + 580 - 580 + 650 + 650);
    // Same total as the carrier cost of the confirmed orders.
    expect(row?.total).toBe(result.currencies[0]?.confirmed.cost);
  });

  it('matches the confirmed cost of the demo, carrier by carrier', () => {
    const demo = buildDemoDataset();
    const orders = autoOrdersImport(table(demo.orders.text)).input;
    const carrier = autoCarrierImport(table(demo.carrier.text)).input;
    const result = runAnalysis(orders, carrier, DEMO_SETTINGS);
    for (const summary of result.currencies) {
      const rows = costComposition(result, summary.currency);
      const total = rows.reduce((sum, row) => sum + row.total, 0);
      expect(total).toBe(summary.confirmed.cost);
      for (const row of rows) {
        const positive = Object.values(row.charges).reduce((sum, value) => sum + value, 0);
        expect(positive + row.credits).toBe(row.total);
        expect(row.charges.duties).toBe(0);
        expect(row.charges.vat).toBe(0);
        const engine = summary.composition.find((entry) => entry.carrier === row.carrier);
        expect(engine?.total).toBe(row.total);
      }
    }
  });
});
