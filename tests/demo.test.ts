/**
 * End-to-end check on the demo dataset: the files go through the same steps as in the app
 * (CSV parsing, automatic column mapping, format detection, analysis) and the results are
 * compared with the ground truth produced by the generator, order by order.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { autoCarrierImport, autoOrdersImport } from '../src/domain/auto-import';
import { parseCsvText, type RawTable } from '../src/domain/csv/parse';
import { buildDemoDataset, DEMO_SETTINGS } from '../src/domain/demo/generate';
import { isLikelyPersonalDataColumn } from '../src/domain/mapping/headers';
import { runAnalysis } from '../src/domain/pipeline';
import type { AnalysisResult, IssueCode } from '../src/domain/types';

const dataset = buildDemoDataset();

function table(text: string): RawTable {
  const parsed = parseCsvText(text);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.table;
}

const ordersTable = table(dataset.orders.text);
const carrierTable = table(dataset.carrier.text);
const orders = autoOrdersImport(ordersTable);
const carrier = autoCarrierImport(carrierTable);
const result: AnalysisResult = runAnalysis(orders.input, carrier.input, DEMO_SETTINGS);

const headerOf = (t: RawTable, column: number | undefined) => (column === undefined ? undefined : t.headers[column]);
const orderByRef = new Map(result.orders.map((o) => [o.ref, o]));
const issueById = new Map(result.issues.map((issue) => [issue.id, issue]));
const codesOfOrder = (ref: string): IssueCode[] =>
  (orderByRef.get(ref)?.issueIds ?? []).map((id) => issueById.get(id)?.code).filter((c): c is IssueCode => c !== undefined);

describe('demo files', () => {
  it('are deterministic and identical to the committed samples', () => {
    const again = buildDemoDataset();
    expect(again.orders.text).toBe(dataset.orders.text);
    expect(again.carrier.text).toBe(dataset.carrier.text);
    expect(readFileSync(new URL(`../samples/${dataset.orders.fileName}`, import.meta.url), 'utf8')).toBe(dataset.orders.text);
    expect(readFileSync(new URL(`../samples/${dataset.carrier.fileName}`, import.meta.url), 'utf8')).toBe(dataset.carrier.text);
  });

  it('contain at least 150 orders, several parcels per order, supplements, returns and credits', () => {
    expect(result.counts.orders).toBeGreaterThanOrEqual(150);
    expect(result.counts.orderRows).toBeGreaterThan(result.counts.orders);
    expect(result.orders.filter((o) => (o.parcels ?? 0) >= 2).length).toBeGreaterThanOrEqual(3);
    expect(result.lines.some((l) => l.category === 'surcharge')).toBe(true);
    expect(result.lines.some((l) => l.category === 'fuel')).toBe(true);
    expect(result.lines.some((l) => l.category === 'return')).toBe(true);
    expect(result.lines.some((l) => (l.amount ?? 0) < 0)).toBe(true);
    expect(result.currencies.map((c) => c.currency)).toEqual(['CHF', 'EUR']);
  });

  it('are mapped automatically, without using any personal-data column', () => {
    expect(Object.fromEntries(Object.entries(orders.input.mapping).map(([field, col]) => [field, headerOf(ordersTable, col)]))).toEqual({
      orderRef: 'Name',
      trackingNumbers: 'Tracking Number',
      orderDate: 'Created at',
      shippingCharged: 'Shipping',
      subtotal: 'Subtotal',
      currency: 'Currency',
      cancelled: 'Cancelled at',
    });
    expect(Object.fromEntries(Object.entries(carrier.input.mapping).map(([field, col]) => [field, headerOf(carrierTable, col)]))).toEqual({
      lineId: 'N° ligne',
      invoiceNumber: 'N° facture',
      trackingNumber: 'N° de suivi',
      orderRef: 'Référence expéditeur',
      date: "Date d'expédition",
      amount: 'Montant HT',
      vatAmount: 'TVA',
      currency: 'Devise',
      carrier: 'Transporteur',
      chargeLabel: 'Libellé',
    });
    const mappedHeaders = [
      ...Object.values(orders.input.mapping).map((c) => headerOf(ordersTable, c)),
      ...Object.values(carrier.input.mapping).map((c) => headerOf(carrierTable, c)),
    ];
    expect(mappedHeaders.some((h) => h !== undefined && isLikelyPersonalDataColumn(h))).toBe(false);
    expect(['Email', 'Shipping Name', 'Shipping Zip', 'Shipping Country'].every(isLikelyPersonalDataColumn)).toBe(true);
  });

  it('have their formats detected', () => {
    expect(orders.detected).toMatchObject({ decimalSeparator: 'dot', currency: 'CHF' });
    expect(carrier.detected).toMatchObject({ decimalSeparator: 'comma', dateOrder: 'dmy', currency: 'CHF', taxBasisHint: 'net' });
  });
});

describe('demo analysis against the ground truth', () => {
  it('gives every order its expected status', () => {
    const mismatches = dataset.truth
      .map((t) => ({ ref: t.ref, expected: t.expectedStatus, actual: orderByRef.get(t.ref)?.status }))
      .filter((m) => m.expected !== m.actual);
    expect(mismatches).toEqual([]);
  });

  it('reproduces the cost and the customer shipping of every confirmed order', () => {
    const confirmed = dataset.truth.filter((t) => t.expectedStatus === 'confirmed');
    expect(confirmed.length).toBeGreaterThan(120);
    for (const t of confirmed) {
      const o = orderByRef.get(t.ref);
      expect({ ref: t.ref, cost: o?.cost, charged: o?.charged, currency: o?.currency }).toEqual({
        ref: t.ref,
        cost: t.cost,
        charged: t.chargedNet,
        currency: t.currency,
      });
    }
  });

  it('computes the confirmed totals of each currency like an independent sum', () => {
    for (const summary of result.currencies) {
      const truth = dataset.truth.filter((t) => t.expectedStatus === 'confirmed' && t.currency === summary.currency);
      const charged = truth.reduce((sum, t) => sum + t.chargedNet, 0);
      const cost = truth.reduce((sum, t) => sum + (t.cost ?? 0), 0);
      const uncovered = truth.reduce((sum, t) => sum + Math.max(0, (t.cost ?? 0) - t.chargedNet), 0);
      expect(summary.orders.confirmed).toBe(truth.length);
      expect(summary.confirmed).toMatchObject({ charged, cost, uncovered, net: charged - cost });
    }
  });

  it('detects every deliberate anomaly', () => {
    for (const anomaly of dataset.anomalies) {
      for (const ref of anomaly.orders) {
        const codes = codesOfOrder(ref);
        for (const code of anomaly.orderCodes) {
          expect({ anomaly: anomaly.id, ref, code, found: codes.includes(code) }).toEqual({ anomaly: anomaly.id, ref, code, found: true });
        }
      }
      for (const key of anomaly.lines) {
        // Rows of the raw carrier file whose reference or tracking cell holds the key.
        const keyColumns = [carrier.input.mapping.orderRef, carrier.input.mapping.trackingNumber];
        const rows = carrierTable.rows
          .map((cells, i) => ({ cells, row: carrierTable.rowNumbers[i] }))
          .filter(({ cells }) => keyColumns.some((column) => column !== undefined && cells[column] === key))
          .map(({ row }) => row);
        const lines = result.lines.filter((l) => rows.includes(l.row));
        expect({ anomaly: anomaly.id, key, found: lines.length > 0 }).toEqual({ anomaly: anomaly.id, key, found: true });
        const codes = lines.flatMap((l) => l.issueIds.map((id) => issueById.get(id)?.code));
        for (const code of anomaly.lineCodes) {
          expect({ anomaly: anomaly.id, key, code, found: codes.includes(code) }).toEqual({ anomaly: anomaly.id, key, code, found: true });
        }
      }
    }
  });

  it('never removes a line, even the duplicates', () => {
    expect(result.lines).toHaveLength(carrierTable.rows.length);
    expect(result.lines.filter((l) => l.duplicateGroup !== null).length).toBeGreaterThanOrEqual(4);
  });

  it('keeps duties out of the shipping cost and reports them separately', () => {
    const eur = result.currencies.find((c) => c.currency === 'EUR');
    expect(eur?.excludedCharges.duties).toBe(2 * (2340 + 1875));
  });

  it('notes that the uninvoiced orders are later than the carrier invoices', () => {
    const late = dataset.anomalies.find((a) => a.id === 'notInvoicedYet');
    expect(late?.orders.length).toBeGreaterThan(0);
    for (const ref of late?.orders ?? []) {
      const issue = (orderByRef.get(ref)?.issueIds ?? []).map((id) => issueById.get(id)).find((i) => i?.code === 'NO_CARRIER_COST');
      expect(issue?.params.afterCarrierPeriod).toBe(true);
    }
  });
});
