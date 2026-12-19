import type { AmountCell, CellProblem, IssueCode, MultiRowMode, OrderRow } from '../types';
import type { IssueCollector } from './issues';

/** One order after merging all its rows (Shopify exports one row per line item). */
export interface AggregatedOrder {
  key: string;
  ref: string;
  rows: number[];
  date: string | null;
  currency: string | null;
  /** Shipping paid by the customer, as in the file; null when missing or invalid. */
  shipping: number | null;
  shippingTax: number | null;
  /** null when missing, invalid or conflicting (the simulator then treats the threshold as unknown). */
  subtotal: number | null;
  trackingNumbers: string[];
  cancelled: boolean;
}

export interface OrdersMeta {
  currencyMapped: boolean;
  dateMapped: boolean;
  /** True when per-row shipping tax amounts are needed to convert to the comparison basis. */
  shippingTaxUsed: boolean;
}

interface AmountAggregate {
  value: number | null;
  invalid: Array<{ row: number; raw: string }>;
  roundedRows: number[];
  distinct: number[];
  okRows: number[];
}

function aggregateAmount(rows: readonly OrderRow[], pick: (row: OrderRow) => AmountCell, mode: MultiRowMode): AmountAggregate {
  const invalid: Array<{ row: number; raw: string }> = [];
  const roundedRows: number[] = [];
  const okRows: number[] = [];
  const values: number[] = [];
  for (const row of rows) {
    const cell = pick(row);
    if (cell.state === 'invalid') invalid.push({ row: row.row, raw: cell.raw });
    if (cell.state === 'ok') {
      values.push(cell.value);
      okRows.push(row.row);
      if (cell.rounded) roundedRows.push(row.row);
    }
  }
  if (values.length === 0) return { value: null, invalid, roundedRows, distinct: [], okRows };
  const distinct = [...new Set(values)];
  if (mode === 'sumLines') {
    return { value: values.reduce((total, value) => total + value, 0), invalid, roundedRows, distinct, okRows };
  }
  return { value: values[0] ?? null, invalid, roundedRows, distinct, okRows };
}

const PROBLEM_CODES: Record<CellProblem['type'], IssueCode> = {
  invalid_date: 'INVALID_DATE',
  invalid_currency: 'INVALID_CURRENCY',
  ambiguous_currency: 'AMBIGUOUS_CURRENCY',
  currency_hint_conflict: 'CURRENCY_HINT_CONFLICT',
  scientific_notation: 'SCIENTIFIC_NOTATION_ID',
  multiple_ids: 'MULTIPLE_IDS_IN_CELL',
};

/** Turns cell problems of several rows into one issue per (problem type, field). */
export function reportCellProblems(
  entries: ReadonlyArray<{ row: number; problems: readonly CellProblem[] }>,
  collector: IssueCollector,
  target: { file: 'orders' | 'carrier'; orderKeys: string[]; lineIndexes?: number[]; blocking?: boolean },
): void {
  const groups = new Map<string, { problem: CellProblem; rows: number[]; values: string[] }>();
  for (const entry of entries) {
    for (const problem of entry.problems) {
      const groupKey = `${problem.type}|${problem.field}`;
      const group = groups.get(groupKey) ?? { problem, rows: [], values: [] };
      group.rows.push(entry.row);
      if (!group.values.includes(problem.raw)) group.values.push(problem.raw);
      groups.set(groupKey, group);
    }
  }
  for (const { problem, rows, values } of groups.values()) {
    const code = PROBLEM_CODES[problem.type];
    const params: Record<string, string | readonly string[]> = { field: problem.field, values: values.slice(0, 5) };
    if (problem.type === 'currency_hint_conflict') {
      params.hint = problem.hint;
      params.currency = problem.currency;
    }
    const blockingByDefault = code === 'INVALID_CURRENCY' || code === 'AMBIGUOUS_CURRENCY' || code === 'CURRENCY_HINT_CONFLICT';
    collector.add(code, {
      scope: target.file === 'orders' ? 'order' : 'line',
      file: target.file,
      orderKeys: target.orderKeys,
      lineIndexes: target.lineIndexes ?? [],
      orderRows: target.file === 'orders' ? rows : [],
      carrierRows: target.file === 'carrier' ? rows : [],
      params,
      blocking: blockingByDefault ? (target.blocking ?? true) : false,
    });
  }
}

/**
 * Groups order rows by normalized reference and merges order-level values without double
 * counting: in "orderLevel" mode a shipping amount repeated on every line-item row is counted
 * once, and different values on rows of the same order are reported instead of being added.
 */
export function aggregateOrders(
  rows: readonly OrderRow[],
  mode: MultiRowMode,
  meta: OrdersMeta,
  collector: IssueCollector,
): AggregatedOrder[] {
  const groups = new Map<string, OrderRow[]>();
  const rowsWithoutRef: number[] = [];
  for (const row of rows) {
    if (row.ref === null) {
      rowsWithoutRef.push(row.row);
      continue;
    }
    const group = groups.get(row.ref);
    if (group) group.push(row);
    else groups.set(row.ref, [row]);
  }
  if (rowsWithoutRef.length > 0) {
    collector.add('ROWS_WITHOUT_REFERENCE', {
      scope: 'file',
      file: 'orders',
      orderRows: rowsWithoutRef,
      params: { count: rowsWithoutRef.length },
    });
  }

  const orders: AggregatedOrder[] = [];
  for (const [key, orderRows] of groups) {
    const rowNumbers = orderRows.map((row) => row.row);
    const base = { scope: 'order' as const, file: 'orders' as const, orderKeys: [key] };

    // Reference variants that collapse to the same key ("#1001" and "1001").
    const variants = [...new Set(orderRows.map((row) => row.refRaw.trim()))];
    if (variants.length > 1) {
      collector.add('AMBIGUOUS_ORDER_REFERENCE', { ...base, orderRows: rowNumbers, params: { variants } });
    }

    // Shipping charged to the customer.
    const shipping = aggregateAmount(orderRows, (row) => row.shipping, mode);
    let shippingValue = shipping.value;
    if (shipping.invalid.length > 0) {
      collector.add('INVALID_CUSTOMER_SHIPPING', {
        ...base,
        orderRows: shipping.invalid.map((entry) => entry.row),
        params: { values: shipping.invalid.map((entry) => entry.raw).slice(0, 5) },
      });
      if (shipping.okRows.length === 0) shippingValue = null;
    } else if (shippingValue === null) {
      collector.add('MISSING_CUSTOMER_SHIPPING', { ...base, orderRows: rowNumbers });
    }
    if (mode === 'orderLevel' && shipping.distinct.length > 1) {
      collector.add('CONFLICTING_ORDER_VALUES', {
        ...base,
        orderRows: shipping.okRows,
        params: { field: 'shipping', amounts: shipping.distinct },
      });
    } else if (mode === 'orderLevel' && shipping.okRows.length > 1) {
      collector.add('REPEATED_ORDER_VALUE', {
        ...base,
        orderRows: shipping.okRows,
        params: { field: 'shipping', count: shipping.okRows.length },
      });
    }
    if (shippingValue !== null && shippingValue < 0) {
      collector.add('NEGATIVE_CUSTOMER_SHIPPING', { ...base, orderRows: rowNumbers, params: { amount: shippingValue } });
    }

    // Shipping tax (only matters when converting to the comparison basis).
    const shippingTax = aggregateAmount(orderRows, (row) => row.shippingTax, mode);
    if (shippingTax.invalid.length > 0) {
      collector.add('INVALID_TAX_AMOUNT', {
        ...base,
        orderRows: shippingTax.invalid.map((entry) => entry.row),
        params: { field: 'shippingTax', values: shippingTax.invalid.map((entry) => entry.raw).slice(0, 5) },
      });
    }
    let shippingTaxValue = shippingTax.invalid.length > 0 ? null : shippingTax.value;
    if (mode === 'orderLevel' && shippingTax.distinct.length > 1) {
      collector.add('CONFLICTING_ORDER_VALUES', {
        ...base,
        orderRows: shippingTax.okRows,
        params: { field: 'shippingTax', amounts: shippingTax.distinct },
        blocking: meta.shippingTaxUsed,
      });
      shippingTaxValue = null;
    }

    // Merchandise subtotal (simulator only: never blocking).
    const subtotal = aggregateAmount(orderRows, (row) => row.subtotal, mode);
    let subtotalValue = subtotal.value;
    if (subtotal.invalid.length > 0) {
      collector.add('INVALID_SUBTOTAL', {
        ...base,
        orderRows: subtotal.invalid.map((entry) => entry.row),
        params: { values: subtotal.invalid.map((entry) => entry.raw).slice(0, 5) },
      });
      subtotalValue = null;
    }
    if (mode === 'orderLevel' && subtotal.distinct.length > 1) {
      collector.add('CONFLICTING_ORDER_VALUES', {
        ...base,
        orderRows: subtotal.okRows,
        params: { field: 'subtotal', amounts: subtotal.distinct },
        blocking: false,
        severity: 'warning',
      });
      subtotalValue = null;
    }

    const roundedRows = [...shipping.roundedRows, ...shippingTax.roundedRows, ...subtotal.roundedRows];
    if (roundedRows.length > 0) collector.add('ROUNDED_AMOUNT', { ...base, orderRows: roundedRows });

    // Currency. A blank currency cell on a secondary line-item row (Shopify) falls back to the
    // default currency: it must not conflict with the currency written on the first row.
    const explicitRows = orderRows.filter((row) => row.currencySource === 'column');
    const currencyRows = explicitRows.length > 0 ? explicitRows : orderRows;
    const currencies = [...new Set(currencyRows.map((row) => row.currency).filter((c): c is string => c !== null))];
    if (currencies.length > 1) {
      collector.add('CONFLICTING_ORDER_VALUES', { ...base, orderRows: rowNumbers, params: { field: 'currency', values: currencies } });
    }
    const currency = currencies[0] ?? null;
    if (meta.currencyMapped && currency !== null && orderRows.every((row) => row.currencySource === 'default')) {
      collector.add('CURRENCY_DEFAULTED', { ...base, orderRows: rowNumbers, params: { currency } });
    }

    // Date: earliest valid date among the rows.
    const dates = orderRows.map((row) => row.date).filter((d): d is string => d !== null).sort();
    const date = dates[0] ?? null;
    const hasInvalidDate = orderRows.some((row) => row.problems.some((problem) => problem.type === 'invalid_date'));
    if (meta.dateMapped && date === null && !hasInvalidDate) {
      collector.add('MISSING_DATE', { ...base, orderRows: rowNumbers });
    }

    reportCellProblems(
      orderRows.map((row) => ({ row: row.row, problems: row.problems })),
      collector,
      { file: 'orders', orderKeys: [key] },
    );

    // Rows exported twice (identical in every column).
    const fingerprints = new Map<string, number[]>();
    for (const row of orderRows) {
      const list = fingerprints.get(row.rawFingerprint) ?? [];
      list.push(row.row);
      fingerprints.set(row.rawFingerprint, list);
    }
    for (const duplicateRows of fingerprints.values()) {
      if (duplicateRows.length < 2) continue;
      collector.add('DUPLICATE_ORDER_ROW', {
        ...base,
        orderRows: duplicateRows,
        params: { count: duplicateRows.length, mode },
        // Summing duplicated rows would double count; order-level values are deduplicated anyway.
        blocking: mode === 'sumLines',
        severity: mode === 'sumLines' ? 'warning' : 'info',
      });
    }

    const trackingNumbers: string[] = [];
    for (const row of orderRows) {
      for (const tracking of row.trackingNumbers) if (!trackingNumbers.includes(tracking)) trackingNumbers.push(tracking);
    }

    orders.push({
      key,
      ref: variants[0] ?? key,
      rows: rowNumbers,
      date,
      currency,
      shipping: shippingValue,
      shippingTax: shippingTaxValue,
      subtotal: subtotalValue,
      trackingNumbers,
      cancelled: orderRows.some((row) => row.cancelled),
    });
  }
  return orders;
}
