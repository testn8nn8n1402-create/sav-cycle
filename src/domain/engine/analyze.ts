import { isShippingCostCategory } from '../parsers/charge-category';
import type {
  AnalysisResult,
  AnalysisSettings,
  CarrierLineResult,
  CarrierRow,
  DateRange,
  Issue,
  IssueCode,
  MatchMethod,
  OrderResult,
  OrderRow,
  OrderStatus,
} from '../types';
import { aggregateOrders, reportCellProblems, type AggregatedOrder } from './aggregate';
import { detectDuplicateCharges } from './duplicates';
import { IssueCollector } from './issues';
import { matchCarrierLines } from './match';
import { emptyCategoryAmounts, summarizeCurrency } from './summary';
import { toComparisonBasis, type ComparisonConversion } from './tax';

/** Bumped whenever a rule changes the results for the same input. */
export const ENGINE_VERSION = '1.1.0';

export interface AnalysisInput {
  orderRows: readonly OrderRow[];
  carrierRows: readonly CarrierRow[];
  settings: AnalysisSettings;
  /** Which optional columns were mapped (changes some messages and capabilities). */
  meta: {
    orders: { currencyMapped: boolean; dateMapped: boolean; subtotalMapped: boolean; trackingMapped: boolean };
    carrier: { currencyMapped: boolean; chargeLabelMapped: boolean };
  };
}

function dateRange(dates: Iterable<string | null>): DateRange | null {
  let min: string | null = null;
  let max: string | null = null;
  for (const date of dates) {
    if (date === null) continue;
    if (min === null || date < min) min = date;
    if (max === null || date > max) max = date;
  }
  return min !== null && max !== null ? { min, max } : null;
}

function primaryCarrierOf(lines: readonly CarrierLineResult[]): string | null {
  const totals = new Map<string, number>();
  for (const line of lines) {
    if (!line.countsAsShippingCost || line.amount === null || line.amount <= 0) continue;
    totals.set(line.carrier, (totals.get(line.carrier) ?? 0) + line.amount);
  }
  let best: string | null = null;
  let bestAmount = -Infinity;
  for (const [carrier, amount] of [...totals].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (amount > bestAmount) {
      best = carrier;
      bestAmount = amount;
    }
  }
  if (best !== null) return best;
  const names = [...new Set(lines.map((line) => line.carrier))].sort();
  return names[0] ?? null;
}

function reportConversionFailures(
  failures: ReadonlyArray<{ conversion: ComparisonConversion; currency: string | null; row: number; lineIndex?: number }>,
  side: 'orders' | 'carrier',
  orderKey: string,
  collector: IssueCollector,
): void {
  const unknown = failures.filter((f) => !f.conversion.ok && f.conversion.reason === 'basis_unknown');
  const missingRate = failures.filter((f) => !f.conversion.ok && f.conversion.reason === 'rate_missing');
  const common = {
    scope: 'order' as const,
    file: side,
    orderKeys: [orderKey],
  };
  if (unknown.length > 0) {
    collector.add('TAX_BASIS_UNKNOWN', {
      ...common,
      orderRows: side === 'orders' ? unknown.map((f) => f.row) : [],
      carrierRows: side === 'carrier' ? unknown.map((f) => f.row) : [],
      lineIndexes: unknown.flatMap((f) => (f.lineIndex === undefined ? [] : [f.lineIndex])),
      params: { side },
    });
  }
  if (missingRate.length > 0) {
    collector.add('VAT_RATE_MISSING', {
      ...common,
      orderRows: side === 'orders' ? missingRate.map((f) => f.row) : [],
      carrierRows: side === 'carrier' ? missingRate.map((f) => f.row) : [],
      lineIndexes: missingRate.flatMap((f) => (f.lineIndex === undefined ? [] : [f.lineIndex])),
      params: { side, currency: missingRate[0]?.currency ?? '' },
    });
  }
}

/**
 * Runs the full analysis. Pure and deterministic: the same input always gives the same output
 * (no clock, no randomness, stable ordering). See README "Règles d'analyse" for the rules.
 */
export function analyze(input: AnalysisInput): AnalysisResult {
  const { settings, meta } = input;
  const target = settings.tax.comparisonBasis;
  const collector = new IssueCollector();

  /* 1. Orders: merge rows, detect order-level data problems. */
  const shippingTaxUsed = settings.tax.orders.basis !== 'unknown' && settings.tax.orders.basis !== target;
  const aggregated = aggregateOrders(
    input.orderRows,
    settings.multiRowMode,
    { currencyMapped: meta.orders.currencyMapped, dateMapped: meta.orders.dateMapped, shippingTaxUsed },
    collector,
  );
  const orderIndex = new Map<string, AggregatedOrder>(aggregated.map((order) => [order.key, order]));

  for (const [file, rows, mapped] of [
    ['orders', input.orderRows, meta.orders.currencyMapped],
    ['carrier', input.carrierRows, meta.carrier.currencyMapped],
  ] as const) {
    const first = rows[0];
    if (!mapped && first && rows.every((row) => row.currencySource === 'default')) {
      collector.add('CURRENCY_ASSUMED', { scope: 'file', file, params: { currency: first.currency ?? '' } });
    }
  }

  const ordersPeriod = dateRange(aggregated.map((order) => order.date));
  const carrierPeriod = dateRange(input.carrierRows.map((line) => line.date));

  /* 2. Matching carrier lines to orders. */
  const matches = matchCarrierLines(input.carrierRows, orderIndex, collector, ordersPeriod);

  /* 3. Line-level checks and conversion to the comparison basis. */
  const conversions: Array<ComparisonConversion | null> = [];
  input.carrierRows.forEach((line, index) => {
    const match = matches[index];
    const matchedKey = match?.status === 'matched' ? match.orderKey : null;
    const orderKeys = matchedKey ? [matchedKey] : (match?.candidates ?? []);
    const base = { scope: 'line' as const, file: 'carrier' as const, orderKeys, lineIndexes: [index], carrierRows: [line.row] };

    if (line.amount.state !== 'ok') {
      collector.add('INVALID_CARRIER_AMOUNT', {
        ...base,
        params: { reason: line.amount.state === 'empty' ? 'missing' : 'invalid', raw: line.amount.state === 'invalid' ? line.amount.raw : '' },
        // A matched line without a usable amount leaves the order's cost incomplete.
        blocking: matchedKey !== null,
      });
    }
    if (line.vatAmount.state === 'invalid') {
      collector.add('INVALID_TAX_AMOUNT', { ...base, params: { field: 'vatAmount', values: [line.vatAmount.raw] } });
    }
    if ((line.amount.state === 'ok' && line.amount.rounded) || (line.vatAmount.state === 'ok' && line.vatAmount.rounded)) {
      collector.add('ROUNDED_AMOUNT', base);
    }
    reportCellProblems([{ row: line.row, problems: line.problems }], collector, {
      file: 'carrier',
      orderKeys,
      lineIndexes: [index],
      blocking: matchedKey !== null,
    });

    if (line.amount.state === 'ok') {
      const vat = line.vatAmount.state === 'ok' ? line.vatAmount.value : null;
      conversions.push(toComparisonBasis(line.amount.value, vat, line.currency, settings.tax.carrier, target));
    } else {
      conversions.push(null);
    }
  });

  /* 4. Possible duplicate charges (flagged, never removed). */
  const duplicateGroups = detectDuplicateCharges(input.carrierRows, matches, collector);

  const lineResults: CarrierLineResult[] = input.carrierRows.map((line, index) => {
    const match = matches[index];
    const conversion = conversions[index] ?? null;
    return {
      index,
      row: line.row,
      lineId: line.lineId,
      invoiceNumber: line.invoiceNumber,
      tracking: line.tracking,
      refRaw: line.refRaw,
      date: line.date,
      currency: line.currency,
      carrier: line.carrier,
      label: line.label,
      category: line.category,
      amountOriginal: line.amount.state === 'ok' ? line.amount.value : null,
      amount: conversion ? conversion.value : null,
      basisConfirmed: conversion?.ok ?? false,
      countsAsShippingCost: conversion !== null && isShippingCostCategory(line.category),
      status: match?.status ?? 'unmatched',
      orderKey: match?.status === 'matched' ? match.orderKey : null,
      candidateOrderKeys: match?.candidates ?? [],
      matchMethod: match?.method ?? null,
      duplicateGroup: duplicateGroups[index] ?? null,
      issueIds: [],
    };
  });

  /* 5. Order results. */
  const linesByOrder = new Map<string, CarrierLineResult[]>();
  const ordersInConflict = new Set<string>();
  for (const line of lineResults) {
    if (line.status === 'matched' && line.orderKey !== null) {
      const list = linesByOrder.get(line.orderKey) ?? [];
      list.push(line);
      linesByOrder.set(line.orderKey, list);
    }
    if (line.status === 'conflict') for (const key of line.candidateOrderKeys) ordersInConflict.add(key);
  }
  // Tracking numbers billed on a shipping-cost line, whichever order the line went to.
  const billedTrackings = new Set(
    lineResults.filter((line) => isShippingCostCategory(line.category)).map((line) => line.tracking).filter((t): t is string => t !== null),
  );

  const orderState = new Map<string, { hasCarrierInfo: boolean; cancelled: boolean }>();
  const orderResults: OrderResult[] = aggregated.map((order) => {
    const key = order.key;
    const lines = linesByOrder.get(key) ?? [];
    const shippingLines = lines.filter((line) => isShippingCostCategory(line.category));
    const costLines = shippingLines.filter((line) => line.countsAsShippingCost && line.amount !== null);
    const excludedLines = lines.filter((line) => !isShippingCostCategory(line.category) && line.amount !== null);
    const inConflict = ordersInConflict.has(key);
    // A parcel of this order billed under another order (shared tracking number): the order has
    // carrier data, but its own cost cannot be isolated, so it is reviewed rather than "unmatched".
    const billedUnderAnotherOrder = shippingLines.length === 0 && order.trackingNumbers.some((t) => billedTrackings.has(t));
    const hasCarrierInfo = shippingLines.length > 0 || inConflict || billedUnderAnotherOrder;
    orderState.set(key, { hasCarrierInfo, cancelled: order.cancelled });
    const base = { scope: 'order' as const, file: 'orders' as const, orderKeys: [key], orderRows: order.rows };

    // Customer shipping on the comparison basis.
    let charged: number | null = null;
    if (order.shipping !== null) {
      const conversion = toComparisonBasis(order.shipping, order.shippingTax, order.currency, settings.tax.orders, target);
      charged = conversion.value;
      if (!conversion.ok && hasCarrierInfo) {
        reportConversionFailures([{ conversion, currency: order.currency, row: order.rows[0] ?? 0 }], 'orders', key, collector);
      }
    }

    // Carrier lines in another currency than the order cannot be compared without an exchange rate.
    const mismatched = lines.filter(
      (line) => line.amount !== null && line.currency !== null && order.currency !== null && line.currency !== order.currency,
    );
    if (mismatched.length > 0) {
      collector.add('CURRENCY_MISMATCH', {
        ...base,
        carrierRows: mismatched.map((line) => line.row),
        lineIndexes: mismatched.map((line) => line.index),
        params: {
          orderCurrency: order.currency ?? '',
          lineCurrencies: [...new Set(mismatched.map((line) => line.currency ?? ''))],
        },
      });
    }

    const carrierFailures = costLines
      .map((line) => ({ conversion: conversions[line.index], currency: line.currency, row: line.row, lineIndex: line.index }))
      .filter((f): f is { conversion: ComparisonConversion; currency: string | null; row: number; lineIndex: number } => f.conversion != null && !f.conversion.ok);
    if (carrierFailures.length > 0) reportConversionFailures(carrierFailures, 'carrier', key, collector);

    const costByCategory = emptyCategoryAmounts();
    let cost: number | null = null;
    let credits = 0;
    if (shippingLines.length > 0 && mismatched.length === 0 && order.currency !== null) {
      cost = 0;
      for (const line of costLines) {
        if (line.currency !== order.currency || line.amount === null) continue;
        cost += line.amount;
        costByCategory[line.category] += line.amount;
        if (line.amount < 0) credits += line.amount;
      }
    }
    let excludedCharges = 0;
    for (const line of excludedLines) {
      if (line.currency === order.currency && line.amount !== null) excludedCharges += line.amount;
    }
    const duties = excludedLines.filter((line) => line.category === 'duties');
    const vatLines = excludedLines.filter((line) => line.category === 'vat');
    if (duties.length > 0) {
      collector.add('DUTIES_EXCLUDED', {
        ...base,
        carrierRows: duties.map((line) => line.row),
        lineIndexes: duties.map((line) => line.index),
        params: { amount: duties.reduce((total, line) => total + (line.amount ?? 0), 0), currency: duties[0]?.currency ?? '' },
      });
    }
    if (vatLines.length > 0) {
      collector.add('VAT_LINES_EXCLUDED', {
        ...base,
        carrierRows: vatLines.map((line) => line.row),
        lineIndexes: vatLines.map((line) => line.index),
        params: { amount: vatLines.reduce((total, line) => total + (line.amount ?? 0), 0), currency: vatLines[0]?.currency ?? '' },
      });
    }

    if (cost !== null && cost < 0) {
      collector.add('NEGATIVE_NET_COST', {
        ...base,
        carrierRows: costLines.map((line) => line.row),
        lineIndexes: costLines.map((line) => line.index),
        params: { amount: cost, currency: order.currency ?? '' },
      });
    } else if (credits < 0) {
      const creditLines = costLines.filter((line) => (line.amount ?? 0) < 0);
      collector.add('CREDIT_APPLIED', {
        ...base,
        carrierRows: creditLines.map((line) => line.row),
        lineIndexes: creditLines.map((line) => line.index),
        params: { amount: credits, currency: order.currency ?? '' },
      });
    }

    // Parcels listed in the orders file but absent from the carrier file: cost probably incomplete.
    if (shippingLines.length > 0 && order.trackingNumbers.length > 0) {
      const billed = new Set(lines.map((line) => line.tracking).filter((t): t is string => t !== null));
      const missing = order.trackingNumbers.filter((tracking) => !billed.has(tracking));
      if (missing.length > 0) {
        collector.add('TRACKING_WITHOUT_CARRIER_LINE', { ...base, params: { trackings: missing } });
      }
    }

    if (order.cancelled) {
      collector.add('ORDER_CANCELLED', {
        ...base,
        // Costs attached to a cancelled order are real costs: they must be checked, not hidden.
        blocking: hasCarrierInfo,
        severity: hasCarrierInfo ? 'warning' : 'info',
        params: { withCarrierCost: hasCarrierInfo },
      });
    } else if (!hasCarrierInfo) {
      collector.add('NO_CARRIER_COST', {
        ...base,
        params: {
          noShippingCharged: order.shipping === 0,
          onlyExcludedCharges: lines.length > 0,
          afterCarrierPeriod: Boolean(carrierPeriod && order.date !== null && order.date > carrierPeriod.max),
          beforeCarrierPeriod: Boolean(carrierPeriod && order.date !== null && order.date < carrierPeriod.min),
        },
      });
    }

    const gap = cost !== null && charged !== null ? cost - charged : null;
    const trackingNumbers = [...order.trackingNumbers];
    for (const line of lines) if (line.tracking && !trackingNumbers.includes(line.tracking)) trackingNumbers.push(line.tracking);
    const methods = [...new Set(lines.map((line) => line.matchMethod).filter((m): m is MatchMethod => m !== null))];

    return {
      key,
      ref: order.ref,
      rows: order.rows,
      date: order.date,
      currency: order.currency,
      chargedOriginal: order.shipping,
      subtotal: order.subtotal,
      charged,
      cost,
      gap,
      uncovered: gap !== null ? Math.max(0, gap) : 0,
      lineIndexes: lines.map((line) => line.index),
      trackingNumbers,
      parcels: trackingNumbers.length > 0 ? trackingNumbers.length : null,
      carriers: [...new Set(lines.map((line) => line.carrier))].sort(),
      primaryCarrier: primaryCarrierOf(lines),
      costByCategory,
      credits,
      excludedCharges,
      matchMethods: methods,
      status: 'confirmed' as OrderStatus,
      issueIds: [],
      blockingCodes: [],
    };
  });

  /* 6. Attach issues and decide each status. */
  const issues: Issue[] = collector.sorted();
  const issuesByOrder = new Map<string, Issue[]>();
  for (const issue of issues) {
    for (const key of issue.orderKeys) {
      const list = issuesByOrder.get(key) ?? [];
      list.push(issue);
      issuesByOrder.set(key, list);
    }
    for (const index of issue.lineIndexes) lineResults[index]?.issueIds.push(issue.id);
  }
  for (const order of orderResults) {
    const { hasCarrierInfo, cancelled } = orderState.get(order.key) ?? { hasCarrierInfo: false, cancelled: false };
    const orderIssues = issuesByOrder.get(order.key) ?? [];
    order.issueIds = orderIssues.map((issue) => issue.id);
    order.blockingCodes = [...new Set(orderIssues.filter((issue) => issue.blocking).map((issue) => issue.code))] as IssueCode[];
    if (cancelled && !hasCarrierInfo) order.status = 'excluded';
    else if (!hasCarrierInfo) order.status = 'unmatched';
    else if (order.blockingCodes.length > 0 || order.cost === null || order.charged === null) order.status = 'review';
    else order.status = 'confirmed';
  }

  /* 7. Summaries per currency. */
  const currencies = new Set<string>();
  for (const order of orderResults) if (order.currency) currencies.add(order.currency);
  for (const line of lineResults) if (line.status !== 'matched' && line.currency) currencies.add(line.currency);
  const summaries = [...currencies]
    .map((currency) => summarizeCurrency(currency, orderResults, lineResults))
    .sort((a, b) => b.orders.total - a.orders.total || a.currency.localeCompare(b.currency));

  return {
    engineVersion: ENGINE_VERSION,
    settings,
    orders: orderResults,
    lines: lineResults,
    issues,
    currencies: summaries,
    counts: {
      orderRows: input.orderRows.length,
      carrierRows: input.carrierRows.length,
      orders: orderResults.length,
      lines: lineResults.length,
      ordersWithoutCurrency: orderResults.filter((order) => order.currency === null).length,
    },
    periods: { orders: ordersPeriod, carrier: carrierPeriod },
    capabilities: {
      hasSubtotal: meta.orders.subtotalMapped && orderResults.some((order) => order.subtotal !== null),
      hasOrderTracking: meta.orders.trackingMapped,
      hasChargeLabels: meta.carrier.chargeLabelMapped,
      hasOrderDates: orderResults.some((order) => order.date !== null),
    },
  };
}

