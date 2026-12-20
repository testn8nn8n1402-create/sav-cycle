/**
 * Engine tests on real CSV text, with expected values computed by hand.
 * Amounts are in minor units (centimes): 7.90 → 790.
 */
import { describe, expect, it } from 'vitest';
import { parseCsvText, type RawTable } from '../csv/parse';
import { CARRIER_FIELDS, ORDER_FIELDS, type CarrierField, type ColumnMapping, type OrderField } from '../mapping/fields';
import { suggestMapping } from '../mapping/suggest';
import { defaultAnalysisSettings, runAnalysis } from '../pipeline';
import type { AnalysisResult, AnalysisSettings, IssueCode, OrderResult, TaxSideSettings } from '../types';

function table(csv: string): RawTable {
  const result = parseCsvText(csv);
  if (!result.ok) throw new Error(result.error);
  return result.table;
}

const NET: TaxSideSettings = { basis: 'net', defaultRateBp: null, rateOverrides: [] };

function settingsWith(patch: Partial<AnalysisSettings> = {}): AnalysisSettings {
  const base = defaultAnalysisSettings();
  return { ...base, tax: { comparisonBasis: 'net', orders: NET, carrier: NET }, ...patch };
}

interface RunOptions {
  settings?: AnalysisSettings;
  decimal?: 'dot' | 'comma';
  /** Default currency of the carrier file (CHF unless given). */
  carrierCurrency?: string;
  ordersMapping?: ColumnMapping<OrderField>;
  carrierMapping?: ColumnMapping<CarrierField>;
}

function run(ordersCsv: string, carrierCsv: string, options: RunOptions = {}): AnalysisResult {
  const orders = table(ordersCsv);
  const carrier = table(carrierCsv);
  const decimal = options.decimal ?? 'dot';
  return runAnalysis(
    {
      table: orders,
      mapping: options.ordersMapping ?? suggestMapping(orders, ORDER_FIELDS).mapping,
      options: { decimalSeparator: decimal, dateOrder: 'dmy', defaultCurrency: 'CHF' },
    },
    {
      table: carrier,
      mapping: options.carrierMapping ?? suggestMapping(carrier, CARRIER_FIELDS).mapping,
      options: { decimalSeparator: decimal, dateOrder: 'dmy', defaultCurrency: options.carrierCurrency ?? 'CHF', defaultCarrierName: 'TestCarrier' },
    },
    options.settings ?? settingsWith(),
  );
}

function order(result: AnalysisResult, ref: string): OrderResult {
  const found = result.orders.find((o) => o.ref === ref);
  if (!found) throw new Error(`order ${ref} not found`);
  return found;
}

function codesOf(result: AnalysisResult, o: OrderResult): IssueCode[] {
  return o.issueIds.map((id) => result.issues.find((issue) => issue.id === id)?.code as IssueCode);
}

function summary(result: AnalysisResult, currency = 'CHF') {
  const found = result.currencies.find((c) => c.currency === currency);
  if (!found) throw new Error(`currency ${currency} not found`);
  return found;
}

describe('basic reconciliation (hand-computed)', () => {
  const result = run(
    [
      'Name,Created at,Currency,Subtotal,Shipping',
      '#1001,2026-09-01,CHF,50.00,7.90',
      '#1002,2026-09-02,CHF,90.00,0.00',
      '#1003,2026-09-03,CHF,30.00,12.00',
    ].join('\n'),
    [
      'Reference,Tracking,Date,Description,Amount,Currency',
      '#1001,T1,02.09.2026,Base,8.50,CHF',
      '#1001,T1,02.09.2026,Fuel surcharge,0.60,CHF',
      '1002,T2,03.09.2026,Base,9.20,CHF',
      '1003,T3,04.09.2026,Base,9.00,CHF',
    ].join('\n'),
  );

  it('computes each order', () => {
    // #1001: 8.50 + 0.60 = 9.10 cost, 7.90 charged → 1.20 not covered
    expect(order(result, '#1001')).toMatchObject({ status: 'confirmed', charged: 790, cost: 910, gap: 120, uncovered: 120, parcels: 1 });
    // #1002: free shipping → the whole 9.20 is not covered
    expect(order(result, '#1002')).toMatchObject({ status: 'confirmed', charged: 0, cost: 920, gap: 920, uncovered: 920 });
    // #1003: 12.00 charged for 9.00 cost → 3.00 surplus, nothing uncovered
    expect(order(result, '#1003')).toMatchObject({ status: 'confirmed', charged: 1200, cost: 900, gap: -300, uncovered: 0 });
  });

  it('computes the confirmed totals', () => {
    const s = summary(result);
    expect(s.orders).toEqual({ total: 3, confirmed: 3, review: 0, unmatched: 0, excluded: 0 });
    // charged 7.90 + 0 + 12.00 = 19.90; cost 9.10 + 9.20 + 9.00 = 27.30
    expect(s.confirmed).toEqual({ charged: 1990, cost: 2730, uncovered: 1040, surplus: 300, net: -740, ordersWithUncovered: 2, parcels: 3 });
    expect(s.uncoveredShare).toBeCloseTo(1040 / 2730, 10); // 38.1 %
    expect(s.coverageRate).toBeCloseTo(1990 / 2730, 10); // 72.9 %
    expect(s.costByCategory.base).toBe(2670);
    expect(s.costByCategory.fuel).toBe(60);
  });

  it('breaks down by carrier and by period', () => {
    const s = summary(result);
    expect(s.byCarrier).toEqual([{ carrier: 'TestCarrier', orders: 3, charged: 1990, cost: 2730, uncovered: 1040, net: -740 }]);
    expect(s.byMonth).toEqual([{ period: '2026-09', start: '2026-09-01', orders: 3, charged: 1990, cost: 2730, uncovered: 1040, net: -740 }]);
    expect(s.byWeek.map((w) => [w.period, w.orders])).toEqual([['2026-W36', 3]]);
    expect(s.composition).toEqual([
      expect.objectContaining({ carrier: 'TestCarrier', lines: 4, total: 2730, credits: 0 }),
    ]);
  });

  it('matches by reference regardless of the leading #', () => {
    expect(result.lines.map((line) => [line.status, line.orderKey, line.matchMethod])).toEqual([
      ['matched', '1001', 'reference'],
      ['matched', '1001', 'reference'],
      ['matched', '1002', 'reference'],
      ['matched', '1003', 'reference'],
    ]);
  });

  it('is deterministic', () => {
    const again = run(
      [
        'Name,Created at,Currency,Subtotal,Shipping',
        '#1001,2026-09-01,CHF,50.00,7.90',
        '#1002,2026-09-02,CHF,90.00,0.00',
        '#1003,2026-09-03,CHF,30.00,12.00',
      ].join('\n'),
      [
        'Reference,Tracking,Date,Description,Amount,Currency',
        '#1001,T1,02.09.2026,Base,8.50,CHF',
        '#1001,T1,02.09.2026,Fuel surcharge,0.60,CHF',
        '1002,T2,03.09.2026,Base,9.20,CHF',
        '1003,T3,04.09.2026,Base,9.00,CHF',
      ].join('\n'),
    );
    expect(again).toEqual(result);
  });
});

describe('Shopify-style multi-row orders', () => {
  const ordersCsv = [
    'Name,Created at,Currency,Subtotal,Shipping,Lineitem name',
    '#2001,2026-09-01,CHF,60.00,7.90,Mug',
    '#2001,2026-09-01,CHF,,,Plate',
    '#2001,2026-09-01,CHF,,,Bowl',
    '#2002,2026-09-01,CHF,40.00,7.90,Cup',
    '#2002,2026-09-01,CHF,40.00,7.90,Saucer',
  ].join('\n');
  const carrierCsv = ['Reference,Amount', '#2001,8.00', '#2002,8.00'].join('\n');

  it('counts order-level shipping once (no double counting)', () => {
    const result = run(ordersCsv, carrierCsv);
    expect(order(result, '#2001')).toMatchObject({ charged: 790, cost: 800, gap: 10, subtotal: 6000, status: 'confirmed', rows: [2, 3, 4] });
    // repeated on every row: still 7.90, flagged as information only
    expect(order(result, '#2002')).toMatchObject({ charged: 790, subtotal: 4000, status: 'confirmed' });
    expect(codesOf(result, order(result, '#2002'))).toContain('REPEATED_ORDER_VALUE');
    expect(summary(result).confirmed).toMatchObject({ charged: 1580, cost: 1600, uncovered: 20 });
    expect(result.counts).toMatchObject({ orderRows: 5, orders: 2 });
  });

  it('adds values up in "sumLines" mode', () => {
    const result = run(ordersCsv, carrierCsv, { settings: settingsWith({ multiRowMode: 'sumLines' }) });
    expect(order(result, '#2002')).toMatchObject({ charged: 1580, subtotal: 8000 });
  });

  it('does not see a currency conflict when secondary rows leave the currency blank', () => {
    const result = run(
      ['Name,Currency,Shipping,Lineitem name', '#2101,EUR,12.90,Lamp', '#2101,,,Shade'].join('\n'),
      ['Reference,Amount,Currency', '#2101,11.00,EUR'].join('\n'),
    );
    const o = order(result, '#2101');
    expect(o).toMatchObject({ currency: 'EUR', charged: 1290, cost: 1100, status: 'confirmed' });
    expect(codesOf(result, o)).not.toContain('CONFLICTING_ORDER_VALUES');
  });

  it('flags different shipping values on rows of one order instead of adding them', () => {
    const result = run(
      ['Name,Shipping', '#3001,7.90', '#3001,9.90'].join('\n'),
      ['Reference,Amount', '3001,8.00'].join('\n'),
    );
    const o = order(result, '#3001');
    expect(o.status).toBe('review');
    expect(o.blockingCodes).toContain('CONFLICTING_ORDER_VALUES');
    const issue = result.issues.find((i) => i.code === 'CONFLICTING_ORDER_VALUES');
    expect(issue?.params).toMatchObject({ field: 'shipping', amounts: [790, 990] });
    expect(summary(result).confirmed.charged).toBe(0);
  });
});

describe('multi-parcel orders and tracking propagation', () => {
  it('sums every parcel of an order and propagates tracking numbers', () => {
    const result = run(
      [
        'Order Number,Order Date,Shipping Total,Tracking Number',
        '4001,01.09.2026,9.90,"T41, T42"',
        '4002,01.09.2026,7.90,',
      ].join('\n'),
      [
        'Reference,Tracking,Description,Amount',
        ',T41,Base,8.00',
        ',T42,Base,8.00',
        '4002,T43,Base,8.00',
        ',T43,Address correction,9.00',
      ].join('\n'),
    );
    // 4001: two parcels at 8.00 → 16.00 cost for 9.90 charged → 6.10 not covered
    expect(order(result, '4001')).toMatchObject({ cost: 1600, charged: 990, gap: 610, parcels: 2, matchMethods: ['tracking'], status: 'confirmed' });
    // 4002: 8.00 + 9.00 surcharge found through the tracking number of the first line
    expect(order(result, '4002')).toMatchObject({ cost: 1700, gap: 910, matchMethods: ['reference', 'propagated'], status: 'confirmed' });
    expect(result.lines[3]).toMatchObject({ matchMethod: 'propagated', orderKey: '4002', category: 'surcharge' });
    expect(summary(result).confirmed).toMatchObject({ charged: 1780, cost: 3300, uncovered: 1520 });
    expect(summary(result).costByCategory).toMatchObject({ base: 2400, surcharge: 900 });
  });

  it('flags a parcel of the orders file that is missing from the carrier file', () => {
    const result = run(
      ['Order Number,Shipping Total,Tracking Number', '4101,9.90,T51;T52'].join('\n'),
      ['Tracking,Amount', 'T51,8.00'].join('\n'),
    );
    const o = order(result, '4101');
    expect(o.status).toBe('review');
    expect(o.blockingCodes).toEqual(['TRACKING_WITHOUT_CARRIER_LINE']);
  });
});

describe('possible duplicates (flagged, never removed)', () => {
  const result = run(
    ['Name,Shipping', '5001,7.90', '5002,7.90', '5003,7.90'].join('\n'),
    [
      'Invoice,Line,Reference,Tracking,Date,Description,Amount',
      'F1,1,5001,T5,02.09.2026,Base,8.00',
      'F1,1,5001,T5,02.09.2026,Base,8.00',
      'F1,3,5002,T6,02.09.2026,Base,8.00',
      'F1,4,5002,T6,02.09.2026,Base,8.00',
      'F1,5,5003,T7,02.09.2026,Base,8.00',
      'F1,6,5003,T7,02.09.2026,Fuel,0.50',
    ].join('\n'),
  );

  it('keeps every line', () => {
    expect(result.lines).toHaveLength(6);
    expect(order(result, '5001').lineIndexes).toEqual([0, 1]);
  });

  it('distinguishes a repeated line id from identical charges with different ids', () => {
    expect(order(result, '5001')).toMatchObject({ status: 'review', blockingCodes: ['DUPLICATE_LINE_ID'], cost: 1600 });
    expect(order(result, '5002')).toMatchObject({ status: 'review', blockingCodes: ['POSSIBLE_DUPLICATE_CHARGE'], cost: 1600 });
    expect(order(result, '5003')).toMatchObject({ status: 'confirmed', cost: 850 });
    expect(result.lines.map((line) => line.duplicateGroup)).toEqual([1, 1, 2, 2, null, null]);
  });

  it('excludes the orders to check from the confirmed totals', () => {
    const s = summary(result);
    expect(s.confirmed).toMatchObject({ charged: 790, cost: 850, uncovered: 60 });
    expect(s.review).toEqual({ orders: 2, charged: 1580, cost: 3200 });
  });

  it('reports line ids reused for different charges', () => {
    const r = run(
      ['Name,Shipping', '5101,7.90'].join('\n'),
      ['Invoice,Line,Reference,Description,Amount', 'F2,1,5101,Base,8.00', 'F3,1,5101,Fuel,0.40', 'F3,1,5101,Remote area,4.50'].join('\n'),
    );
    const issue = r.issues.find((i) => i.code === 'LINE_ID_NOT_UNIQUE');
    expect(issue?.carrierRows).toEqual([3, 4]);
    expect(order(r, '5101')).toMatchObject({ status: 'confirmed', cost: 1290 });
  });
});

describe('credits and negative amounts', () => {
  const result = run(
    ['Name,Shipping', '6001,7.90', '6002,7.90'].join('\n'),
    [
      'Reference,Description,Amount',
      '6001,Base,8.00',
      '6001,Avoir supplément,-2.00',
      '6002,Base,8.00',
      '6002,Indemnisation colis perdu,(45.00)',
      '9999,Avoir,-3.00',
    ].join('\n'),
  );

  it('subtracts credits from the cost', () => {
    // 8.00 − 2.00 = 6.00 cost for 7.90 charged → 1.90 surplus
    expect(order(result, '6001')).toMatchObject({ status: 'confirmed', cost: 600, credits: -200, gap: -190, uncovered: 0 });
    expect(codesOf(result, order(result, '6001'))).toContain('CREDIT_APPLIED');
  });

  it('sends a negative net cost to review', () => {
    // 8.00 − 45.00 = −37.00
    expect(order(result, '6002')).toMatchObject({ status: 'review', cost: -3700, blockingCodes: ['NEGATIVE_NET_COST'] });
  });

  it('lists unmatched credits as unattributed lines', () => {
    expect(summary(result).unmatchedLines).toEqual({ count: 1, amount: -300 });
    expect(result.lines[4]).toMatchObject({ status: 'unmatched' });
  });
});

describe('currencies are never mixed', () => {
  const result = run(
    ['Name,Currency,Shipping', '7001,CHF,7.90', '7002,EUR,9.90', '7003,EUR,9.90'].join('\n'),
    ['Reference,Currency,Amount', '7001,CHF,8.00', '7002,EUR,11.00', '7003,CHF,12.00'].join('\n'),
  );

  it('keeps one summary per currency', () => {
    expect(summary(result, 'CHF').confirmed).toMatchObject({ charged: 790, cost: 800 });
    expect(summary(result, 'EUR').confirmed).toMatchObject({ charged: 990, cost: 1100, uncovered: 110 });
    expect(summary(result, 'EUR').orders).toMatchObject({ total: 2, confirmed: 1, review: 1 });
  });

  it('does not compare an EUR order with a CHF invoice line', () => {
    expect(order(result, '7003')).toMatchObject({ status: 'review', cost: null, gap: null, blockingCodes: ['CURRENCY_MISMATCH'] });
  });
});

describe('US invoices written with a bare "$"', () => {
  const ordersCsv = ['Name,Currency,Shipping', '#9001,USD,7.95', '#9002,USD,24.50'].join('\n');
  const carrierCsv = [
    'Original Customer Reference,Charge Description,Net Charge Amount',
    '#9001,Transportation Charge,$9.12',
    '#9001,Fuel Surcharge,$1.53',
    '#9002,Transportation Charge,"$31.80"',
    '#9002,Billing adjustment,($4.50)',
  ].join('\n');

  it('reads the amounts when the carrier file is in a dollar currency', () => {
    const result = run(ordersCsv, carrierCsv, { carrierCurrency: 'USD' });
    // #9001: 9.12 + 1.53 = 10.65 for 7.95 charged → 2.70 uncovered.
    expect(order(result, '#9001')).toMatchObject({ status: 'confirmed', currency: 'USD', charged: 795, cost: 1065, gap: 270 });
    // #9002: 31.80 − 4.50 (credit) = 27.30 for 24.50 charged → 2.80 uncovered.
    expect(order(result, '#9002')).toMatchObject({ status: 'confirmed', charged: 2450, cost: 2730, gap: 280 });
    expect(summary(result, 'USD').confirmed).toMatchObject({ charged: 3245, cost: 3795, uncovered: 550 });
  });

  it('never takes "$" for a non-dollar currency', () => {
    const result = run(ordersCsv, carrierCsv, { carrierCurrency: 'CHF' });
    expect(result.issues.map((issue) => issue.code)).toContain('AMBIGUOUS_CURRENCY');
    expect(result.currencies.find((c) => c.currency === 'USD')?.orders.confirmed ?? 0).toBe(0);
    expect(result.currencies.find((c) => c.currency === 'CHF')).toBeUndefined();
  });

  it('flags "$" against a currency column that says EUR', () => {
    const result = run(ordersCsv, ['Reference,Currency,Amount', '#9001,EUR,$9.12', '#9002,USD,$27.30'].join('\n'));
    expect(result.issues.map((issue) => issue.code)).toContain('CURRENCY_HINT_CONFLICT');
    expect(order(result, '#9002')).toMatchObject({ status: 'confirmed', cost: 2730, gap: 280 });
  });
});

describe('tax basis', () => {
  const ordersCsv = ['Name,Currency,Shipping', '8001,CHF,7.90', '8002,EUR,9.90'].join('\n');
  const carrierCsv = ['Reference,Currency,Montant HT,TVA', '8001,CHF,8.20,0.66', '8002,EUR,11.00,0.00'].join('\n');
  const grossOrders: TaxSideSettings = { basis: 'gross', defaultRateBp: 810, rateOverrides: [{ currency: 'EUR', rateBp: 0 }] };

  it('converts VAT-inclusive customer shipping to net with the rate of the currency', () => {
    const result = run(ordersCsv, carrierCsv, {
      settings: settingsWith({ tax: { comparisonBasis: 'net', orders: grossOrders, carrier: NET } }),
    });
    // 7.90 / 1.081 = 7.3080… → 7.31 net; carrier 8.20 net → 0.89 not covered
    expect(order(result, '8001')).toMatchObject({ chargedOriginal: 790, charged: 731, cost: 820, gap: 89, status: 'confirmed' });
    // EUR exports at 0 %: 9.90 stays 9.90
    expect(order(result, '8002')).toMatchObject({ charged: 990, cost: 1100, gap: 110 });
  });

  it('converts net carrier lines to gross with the VAT column when comparing gross amounts', () => {
    const result = run(ordersCsv, carrierCsv, {
      settings: settingsWith({ tax: { comparisonBasis: 'gross', orders: grossOrders, carrier: NET } }),
    });
    // 8.20 + 0.66 VAT = 8.86 gross vs 7.90 gross
    expect(order(result, '8001')).toMatchObject({ charged: 790, cost: 886, gap: 96 });
    expect(result.lines[0]).toMatchObject({ amountOriginal: 820, amount: 886, basisConfirmed: true });
  });

  it('confirms nothing when a tax basis is unknown', () => {
    const result = run(ordersCsv, carrierCsv, {
      settings: settingsWith({ tax: { comparisonBasis: 'net', orders: { basis: 'unknown', defaultRateBp: null, rateOverrides: [] }, carrier: NET } }),
    });
    expect(result.orders.every((o) => o.status === 'review')).toBe(true);
    expect(order(result, '8001').blockingCodes).toEqual(['TAX_BASIS_UNKNOWN']);
    expect(summary(result).confirmed.charged).toBe(0);
    // indicative values stay visible for the review
    expect(summary(result).review).toEqual({ orders: 1, charged: 790, cost: 820 });
  });

  it('requires a VAT rate to convert', () => {
    const result = run(ordersCsv, carrierCsv, {
      settings: settingsWith({ tax: { comparisonBasis: 'net', orders: { basis: 'gross', defaultRateBp: null, rateOverrides: [] }, carrier: NET } }),
    });
    expect(order(result, '8001').blockingCodes).toEqual(['VAT_RATE_MISSING']);
  });
});

describe('unmatched data', () => {
  const result = run(
    ['Name,Created at,Shipping', '9001,2026-09-01,0.00', '9002,2026-09-30,7.90', '9003,2026-09-02,7.90'].join('\n'),
    [
      'Reference,Tracking,Date,Amount',
      '9003,T93,03.09.2026,8.00',
      '8888,,05.09.2026,8.00',
      ',,06.09.2026,4.00',
      ',TUNKNOWN,10.09.2026,5.00',
      '7777,TOLD,20.08.2026,6.00',
    ].join('\n'),
  );

  it('reports orders without carrier cost with hints', () => {
    expect(order(result, '9001').status).toBe('unmatched');
    const issue9001 = result.issues.find((i) => i.code === 'NO_CARRIER_COST' && i.orderKeys.includes('9001'));
    expect(issue9001?.params).toMatchObject({ noShippingCharged: true, afterCarrierPeriod: false });
    const issue9002 = result.issues.find((i) => i.code === 'NO_CARRIER_COST' && i.orderKeys.includes('9002'));
    expect(issue9002?.params).toMatchObject({ noShippingCharged: false, afterCarrierPeriod: true });
    expect(summary(result).orders).toMatchObject({ total: 3, confirmed: 1, unmatched: 2 });
  });

  it('reports carrier lines that match no order, with the reason', () => {
    const reasons = result.issues
      .filter((i) => i.code === 'UNMATCHED_CARRIER_LINE')
      .map((i) => [i.carrierRows[0], i.params.reason, i.params.beforeOrdersPeriod]);
    expect(reasons).toEqual([
      [3, 'unknown_reference', false],
      [4, 'no_keys', false],
      [5, 'unknown_tracking', false],
      [6, 'unknown_both', true],
    ]);
    expect(summary(result).unmatchedLines).toEqual({ count: 4, amount: 2300 });
  });
});

describe('conflicts are never resolved by guessing', () => {
  it('does not attribute a line whose reference and tracking disagree', () => {
    const result = run(
      ['Order Number,Shipping Total,Tracking Number', '1101,7.90,TX', '1102,7.90,'].join('\n'),
      ['Reference,Tracking,Amount', '1102,TX,8.00'].join('\n'),
    );
    expect(result.lines[0]).toMatchObject({ status: 'conflict', orderKey: null, candidateOrderKeys: ['1102', '1101'] });
    expect(order(result, '1101')).toMatchObject({ status: 'review', blockingCodes: ['CONFLICTING_MATCH'] });
    expect(order(result, '1102')).toMatchObject({ status: 'review', blockingCodes: ['CONFLICTING_MATCH'] });
  });

  it('flags one tracking number used for two orders', () => {
    const result = run(
      ['Name,Shipping', '1103,7.90', '1104,7.90'].join('\n'),
      ['Reference,Tracking,Description,Amount', '1103,TY,Base,8.00', '1104,TY,Base,9.50', ',TY,Remote area,4.50'].join('\n'),
    );
    // both orders: the shared tracking number, and the surcharge line that could belong to either
    for (const ref of ['1103', '1104']) {
      expect(order(result, ref).blockingCodes).toEqual(['CONFLICTING_MATCH', 'TRACKING_LINKED_TO_MULTIPLE_ORDERS']);
    }
    expect(result.lines[2]).toMatchObject({ status: 'conflict' });
  });

  it('also flags the same parcel billed twice under two references as a possible duplicate', () => {
    const result = run(
      ['Name,Shipping', '1107,7.90', '1108,7.90'].join('\n'),
      ['Reference,Tracking,Description,Amount', '1107,TW,Base,8.00', '1108,TW,Base,8.00'].join('\n'),
    );
    expect(order(result, '1107').blockingCodes).toEqual(['POSSIBLE_DUPLICATE_CHARGE', 'TRACKING_LINKED_TO_MULTIPLE_ORDERS']);
  });

  it('does not split a line shared by two orders', () => {
    const result = run(['Name,Shipping', '1105,7.90', '1106,7.90'].join('\n'), ['Reference,Amount', '"1105;1106",12.00'].join('\n'));
    expect(result.lines[0]).toMatchObject({ status: 'conflict', candidateOrderKeys: ['1105', '1106'] });
  });

  it('flags a tracking number listed for two orders in the orders file', () => {
    const result = run(
      ['Order Number,Shipping Total,Tracking Number', '1701,7.90,TZ', '1702,7.90,TZ'].join('\n'),
      ['Tracking,Amount', 'TZ,8.00'].join('\n'),
    );
    expect(result.lines[0]?.status).toBe('conflict');
    expect(order(result, '1701').blockingCodes).toContain('DUPLICATE_TRACKING_IN_ORDERS');
  });

  it('flags two spellings of the same reference', () => {
    const result = run(['Name,Shipping', '#1601,7.90', '1601,'].join('\n'), ['Reference,Amount', '1601,8.00'].join('\n'));
    expect(order(result, '#1601').blockingCodes).toEqual(['AMBIGUOUS_ORDER_REFERENCE']);
  });
});

describe('excluded charges and statuses', () => {
  it('excludes duties and VAT lines from the shipping cost', () => {
    const result = run(
      ['Name,Currency,Shipping', '1201,EUR,14.90'].join('\n'),
      [
        'Reference,Currency,Description,Amount',
        '1201,EUR,International,12.00',
        "1201,EUR,Droits et taxes à l'importation,25.00",
        '1201,EUR,TVA 8.1%,0.97',
      ].join('\n'),
    );
    expect(order(result, '1201')).toMatchObject({ status: 'confirmed', cost: 1200, excludedCharges: 2597, gap: -290 });
    expect(codesOf(result, order(result, '1201'))).toEqual(expect.arrayContaining(['DUTIES_EXCLUDED', 'VAT_LINES_EXCLUDED']));
    expect(summary(result, 'EUR').excludedCharges).toEqual({ duties: 2500, vat: 97 });
  });

  it('excludes cancelled orders without cost but reviews cancelled orders with costs', () => {
    const result = run(
      ['Name,Shipping,Cancelled at', '1301,7.90,2026-09-02', '1302,7.90,2026-09-03', '1303,7.90,'].join('\n'),
      ['Reference,Amount', '1302,8.00', '1303,8.00'].join('\n'),
    );
    expect(order(result, '1301').status).toBe('excluded');
    expect(order(result, '1302')).toMatchObject({ status: 'review', blockingCodes: ['ORDER_CANCELLED'] });
    expect(order(result, '1303').status).toBe('confirmed');
  });

  it('reviews an order with an unreadable carrier amount', () => {
    const result = run(['Name,Shipping', '1401,7.90'].join('\n'), ['Reference,Description,Amount', '1401,Base,8.00', '1401,Fuel,N/A'].join('\n'));
    expect(order(result, '1401')).toMatchObject({ status: 'review', blockingCodes: ['INVALID_CARRIER_AMOUNT'], cost: 800 });
  });

  it('reviews orders with invalid or missing customer shipping', () => {
    const result = run(['Name,Shipping', '1501,abc', '1502,'].join('\n'), ['Reference,Amount', '1501,8.00', '1502,8.00'].join('\n'), {
      ordersMapping: { orderRef: 0, shippingCharged: 1 },
    });
    expect(order(result, '1501')).toMatchObject({ status: 'review', blockingCodes: ['INVALID_CUSTOMER_SHIPPING'], charged: null });
    expect(order(result, '1502')).toMatchObject({ status: 'review', blockingCodes: ['MISSING_CUSTOMER_SHIPPING'], charged: null });
  });

  it('ignores tracking numbers corrupted by scientific notation', () => {
    const result = run(['Name,Shipping', '1801,7.90'].join('\n'), ['Tracking,Amount', '9.87654E+11,8.00'].join('\n'));
    expect(result.lines[0]).toMatchObject({ tracking: null, status: 'unmatched' });
    expect(result.issues.map((i) => i.code)).toContain('SCIENTIFIC_NOTATION_ID');
  });

  it('reports order rows without reference', () => {
    const result = run(['Name,Shipping', '1901,7.90', ',7.90'].join('\n'), ['Reference,Amount', '1901,8.00'].join('\n'));
    expect(result.issues.find((i) => i.code === 'ROWS_WITHOUT_REFERENCE')?.orderRows).toEqual([3]);
    expect(result.counts.orders).toBe(1);
  });
});

describe('comma decimals and semicolons (French Excel export)', () => {
  it('reads the same amounts', () => {
    const result = run(
      ['Référence;Date;Frais de port', '1001;01/09/2026;7,90', '1002;02/09/2026;1 234,50'].join('\n'),
      ['Référence expéditeur;Montant HT', '1001;8,50', '1002;1.200,00'].join('\n'),
      { decimal: 'comma' },
    );
    expect(order(result, '1001')).toMatchObject({ charged: 790, cost: 850, date: '2026-09-01' });
    expect(order(result, '1002')).toMatchObject({ charged: 123450, cost: 120000 });
  });
});
