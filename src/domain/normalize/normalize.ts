import type { RawTable } from '../csv/parse';
import { hash64 } from '../hash';
import type { CarrierField, ColumnMapping, OrderField } from '../mapping/fields';
import { classifyCharge } from '../parsers/charge-category';
import { isCancelledValue } from '../parsers/flags';
import {
  isScientificNotation,
  normalizeIdentifier,
  normalizeOrderRef,
  normalizeTracking,
  splitIdentifierList,
} from '../parsers/identifiers';
import type { CarrierRow, CellProblem, OrderRow } from '../types';
import { readCell, resolveCurrency, toAmountCell, toDate, type ParseOptions } from './cells';

export type OrdersParseOptions = ParseOptions;

export interface CarrierParseOptions extends ParseOptions {
  /** Carrier name used when the file has no carrier column (single-carrier invoice). */
  defaultCarrierName: string;
}

/** Turns the orders table into typed rows. Unmapped columns are never read. */
export function normalizeOrderRows(
  table: RawTable,
  mapping: ColumnMapping<OrderField>,
  options: OrdersParseOptions,
): OrderRow[] {
  return table.rows.map((cells, index) => {
    const problems: CellProblem[] = [];
    const hints: string[] = [];
    const cell = (field: OrderField) => readCell(cells, mapping[field]);

    const refRaw = cell('orderRef');
    if (refRaw !== '' && isScientificNotation(refRaw)) problems.push({ type: 'scientific_notation', field: 'orderRef', raw: refRaw });

    const trackingNumbers: string[] = [];
    for (const part of splitIdentifierList(cell('trackingNumbers'))) {
      if (isScientificNotation(part)) {
        problems.push({ type: 'scientific_notation', field: 'trackingNumbers', raw: part });
        continue;
      }
      const tracking = normalizeTracking(part);
      if (tracking && !trackingNumbers.includes(tracking)) trackingNumbers.push(tracking);
    }

    const shipping = toAmountCell(cell('shippingCharged'), options.decimalSeparator, hints);
    const shippingTax = toAmountCell(cell('shippingTax'), options.decimalSeparator, hints);
    const subtotal = toAmountCell(cell('subtotal'), options.decimalSeparator, hints);
    const { currency, source } = resolveCurrency(
      cell('currency'),
      mapping.currency !== undefined,
      hints,
      options.defaultCurrency,
      problems,
    );

    return {
      row: table.rowNumbers[index] ?? index + 2,
      refRaw,
      ref: normalizeOrderRef(refRaw),
      date: toDate(cell('orderDate'), options.dateOrder, 'orderDate', problems),
      shipping,
      shippingTax,
      subtotal,
      currency,
      currencySource: source,
      trackingNumbers,
      cancelled: isCancelledValue(cell('cancelled')),
      rawFingerprint: hash64(cells.join('\u0001')),
      problems,
    };
  });
}

/** Turns the carrier table into typed rows. Unmapped columns are never read. */
export function normalizeCarrierRows(
  table: RawTable,
  mapping: ColumnMapping<CarrierField>,
  options: CarrierParseOptions,
): CarrierRow[] {
  return table.rows.map((cells, index) => {
    const problems: CellProblem[] = [];
    const hints: string[] = [];
    const cell = (field: CarrierField) => readCell(cells, mapping[field]);

    const identifier = (field: 'lineId' | 'invoiceNumber'): string | null => {
      const raw = cell(field);
      if (raw !== '' && isScientificNotation(raw)) {
        problems.push({ type: 'scientific_notation', field, raw });
        return null;
      }
      return normalizeIdentifier(raw);
    };

    let tracking: string | null = null;
    const trackingParts = splitIdentifierList(cell('trackingNumber'));
    if (trackingParts.length > 1) problems.push({ type: 'multiple_ids', field: 'trackingNumber', raw: cell('trackingNumber') });
    const firstTracking = trackingParts[0];
    if (firstTracking !== undefined) {
      if (isScientificNotation(firstTracking)) {
        problems.push({ type: 'scientific_notation', field: 'trackingNumber', raw: firstTracking });
      } else {
        tracking = normalizeTracking(firstTracking);
      }
    }

    const refCell = cell('orderRef');
    const refs: string[] = [];
    for (const part of splitIdentifierList(refCell)) {
      if (isScientificNotation(part)) {
        problems.push({ type: 'scientific_notation', field: 'orderRef', raw: part });
        continue;
      }
      const ref = normalizeOrderRef(part);
      if (ref && !refs.includes(ref)) refs.push(ref);
    }
    if (refs.length > 1) problems.push({ type: 'multiple_ids', field: 'orderRef', raw: refCell });

    const amount = toAmountCell(cell('amount'), options.decimalSeparator, hints);
    const vatAmount = toAmountCell(cell('vatAmount'), options.decimalSeparator, hints);
    const { currency, source } = resolveCurrency(
      cell('currency'),
      mapping.currency !== undefined,
      hints,
      options.defaultCurrency,
      problems,
    );
    const label = cell('chargeLabel') || null;

    return {
      row: table.rowNumbers[index] ?? index + 2,
      lineId: identifier('lineId'),
      invoiceNumber: identifier('invoiceNumber'),
      tracking,
      refRaw: refCell || null,
      refs,
      date: toDate(cell('date'), options.dateOrder, 'date', problems),
      amount,
      vatAmount,
      currency,
      currencySource: source,
      carrier: cell('carrier') || options.defaultCarrierName.trim() || 'N/A',
      label,
      category: classifyCharge(label),
      problems,
    };
  });
}
