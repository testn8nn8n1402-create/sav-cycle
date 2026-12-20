import { columnValues, type RawTable } from './csv/parse';
import { analyze } from './engine/analyze';
import type { CarrierField, ColumnMapping, OrderField } from './mapping/fields';
import { detectTaxBasisHint } from './mapping/headers';
import { detectDecimalSeparator, parseAmount, type DecimalSeparator } from './parsers/amount';
import { acceptsDollarSign, currencyInHeader, normalizeCurrency } from './parsers/currency';
import { detectDayMonthOrder, type DayMonthOrder } from './parsers/date';
import { normalizeCarrierRows, normalizeOrderRows, type CarrierParseOptions, type OrdersParseOptions } from './normalize/normalize';
import type { AnalysisResult, AnalysisSettings, TaxBasis } from './types';

export interface OrdersImport {
  table: RawTable;
  mapping: ColumnMapping<OrderField>;
  options: OrdersParseOptions;
}

export interface CarrierImport {
  table: RawTable;
  mapping: ColumnMapping<CarrierField>;
  options: CarrierParseOptions;
}

/** CSV tables + column mapping + settings → analysis. Nothing leaves the browser. */
export function runAnalysis(orders: OrdersImport, carrier: CarrierImport, settings: AnalysisSettings): AnalysisResult {
  const orderRows = normalizeOrderRows(orders.table, orders.mapping, orders.options);
  const carrierRows = normalizeCarrierRows(carrier.table, carrier.mapping, carrier.options);
  return analyze({
    orderRows,
    carrierRows,
    settings,
    meta: {
      orders: {
        currencyMapped: orders.mapping.currency !== undefined,
        dateMapped: orders.mapping.orderDate !== undefined,
        subtotalMapped: orders.mapping.subtotal !== undefined,
        trackingMapped: orders.mapping.trackingNumbers !== undefined,
      },
      carrier: {
        currencyMapped: carrier.mapping.currency !== undefined,
        chargeLabelMapped: carrier.mapping.chargeLabel !== undefined,
      },
    },
  });
}

export function defaultAnalysisSettings(): AnalysisSettings {
  return {
    multiRowMode: 'orderLevel',
    tax: {
      comparisonBasis: 'net',
      orders: { basis: 'unknown', defaultRateBp: null, rateOverrides: [] },
      carrier: { basis: 'unknown', defaultRateBp: null, rateOverrides: [] },
    },
  };
}

export interface DetectedParseOptions {
  decimalSeparator: DecimalSeparator;
  decimalDetected: boolean;
  dateOrder: DayMonthOrder;
  dateAmbiguous: boolean;
  dateInconsistent: boolean;
  /**
   * Currency the file gives by itself: the most frequent value of the currency column, else
   * the only currency written in the amounts ("CHF 9.70", "6,95 €") or their headers
   * ("Betrag CHF", "Montant HT (€)"). Null when the file says nothing (or only "$").
   */
  currency: string | null;
  /** Tax basis read in the amount header ("Montant HT", "total_shipping_tax_incl"). */
  taxBasisHint: TaxBasis | null;
}

/**
 * Detects the decimal separator (from the mapped amount columns), the day/month order (from the
 * mapped date column), the main currency and a tax-basis hint. The user can override each value.
 */
/**
 * The only currency written in the amount cells or named in their headers, when there is
 * exactly one and the bare "$" amounts, if any, agree with it.
 */
function currencyInAmounts(
  table: RawTable,
  amountColumns: ReadonlyArray<number | undefined>,
  amountValues: readonly string[],
  decimal: DecimalSeparator,
): string | null {
  const found = new Set<string>();
  let dollarSign = false;
  for (const value of amountValues) {
    const parsed = parseAmount(value, decimal);
    if (parsed.kind !== 'ok') continue;
    if (parsed.currencyHint) found.add(parsed.currencyHint);
    if (parsed.dollarSign) dollarSign = true;
  }
  for (const column of amountColumns) {
    const named = column === undefined ? null : currencyInHeader(table.headers[column] ?? '');
    if (named) found.add(named);
  }
  if (found.size !== 1) return null;
  const [code] = found;
  return code !== undefined && (!dollarSign || acceptsDollarSign(code)) ? code : null;
}

export function detectParseOptions(
  table: RawTable,
  amountColumns: ReadonlyArray<number | undefined>,
  dateColumn: number | undefined,
  currencyColumn: number | undefined,
  basisColumn: number | undefined,
): DetectedParseOptions {
  const amountValues = amountColumns.flatMap((column) => (column === undefined ? [] : columnValues(table, column, 1000)));
  const fallbackDecimal: DecimalSeparator = table.delimiter === ';' ? 'comma' : 'dot';
  const decimal = detectDecimalSeparator(amountValues, fallbackDecimal);
  const dates = dateColumn === undefined ? null : detectDayMonthOrder(columnValues(table, dateColumn, 1000), 'dmy');

  let currency: string | null = null;
  if (currencyColumn !== undefined) {
    const counts = new Map<string, number>();
    for (const value of columnValues(table, currencyColumn, 5000)) {
      const parsed = normalizeCurrency(value);
      if (parsed.kind === 'ok') counts.set(parsed.code, (counts.get(parsed.code) ?? 0) + 1);
    }
    currency = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
  }
  currency ??= currencyInAmounts(table, amountColumns, amountValues, decimal.separator);

  const header = basisColumn === undefined ? undefined : table.headers[basisColumn];
  return {
    decimalSeparator: decimal.separator,
    decimalDetected: !decimal.usedFallback,
    dateOrder: dates?.order ?? 'dmy',
    dateAmbiguous: dates?.ambiguous ?? false,
    dateInconsistent: dates?.inconsistent ?? false,
    currency,
    taxBasisHint: header ? detectTaxBasisHint(header) : null,
  };
}
