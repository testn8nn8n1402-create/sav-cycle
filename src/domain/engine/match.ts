import type { CarrierRow, DateRange, LineStatus, MatchMethod } from '../types';
import type { AggregatedOrder } from './aggregate';
import type { IssueCollector } from './issues';

export type UnmatchedReason = 'no_keys' | 'unknown_reference' | 'unknown_tracking' | 'unknown_both';

export interface LineMatch {
  status: LineStatus;
  orderKey: string | null;
  candidates: string[];
  method: MatchMethod | null;
  unmatchedReason: UnmatchedReason | null;
}

function pushUnique<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (!list) map.set(key, [value]);
  else if (!list.includes(value)) list.push(value);
}

/**
 * Links carrier lines to orders, deterministically and conservatively:
 *
 * 1. by order reference (carrier "shipper reference" ↔ order reference);
 * 2. by tracking number listed in the orders file;
 * 3. by tracking number propagated from another carrier line of the same parcel
 *    (a surcharge billed later often carries only the tracking number).
 *
 * A line whose reference and tracking point to different orders, or whose identifiers point to
 * several orders, is a conflict: it is attributed to none of them and every order involved is
 * flagged. Nothing is guessed.
 */
export function matchCarrierLines(
  lines: readonly CarrierRow[],
  orders: ReadonlyMap<string, AggregatedOrder>,
  collector: IssueCollector,
  ordersPeriod: DateRange | null,
): LineMatch[] {
  // Tracking numbers declared in the orders file.
  const orderTracking = new Map<string, string[]>();
  for (const order of orders.values()) {
    for (const tracking of order.trackingNumbers) pushUnique(orderTracking, tracking, order.key);
  }
  for (const [tracking, keys] of orderTracking) {
    if (keys.length < 2) continue;
    collector.add('DUPLICATE_TRACKING_IN_ORDERS', {
      scope: 'order',
      file: 'orders',
      orderKeys: keys,
      orderRows: keys.flatMap((key) => orders.get(key)?.rows ?? []),
      params: { tracking, orders: keys.map((key) => orders.get(key)?.ref ?? key) },
    });
  }

  const matches: LineMatch[] = lines.map(() => ({
    status: 'unmatched',
    orderKey: null,
    candidates: [],
    method: null,
    unmatchedReason: null,
  }));
  const pending: number[] = [];

  // Pass 1: references and order-file tracking numbers.
  lines.forEach((line, index) => {
    const match = matches[index];
    if (!match) return;
    const knownRefs = line.refs.filter((ref) => orders.has(ref));
    const trackingCandidates = line.tracking ? (orderTracking.get(line.tracking) ?? []) : [];

    if (knownRefs.length > 1) {
      Object.assign(match, { status: 'conflict', candidates: knownRefs });
      return;
    }
    const refKey = knownRefs[0];
    if (refKey !== undefined) {
      if (trackingCandidates.length > 0 && !trackingCandidates.includes(refKey)) {
        Object.assign(match, { status: 'conflict', candidates: [refKey, ...trackingCandidates] });
      } else {
        Object.assign(match, { status: 'matched', orderKey: refKey, method: 'reference' });
      }
      return;
    }
    if (trackingCandidates.length === 1) {
      Object.assign(match, { status: 'matched', orderKey: trackingCandidates[0], method: 'tracking' });
    } else if (trackingCandidates.length > 1) {
      Object.assign(match, { status: 'conflict', candidates: [...trackingCandidates] });
    } else {
      pending.push(index);
    }
  });

  // Tracking numbers seen on matched lines.
  const links = new Map<string, string[]>();
  const linkLines = new Map<string, number[]>();
  lines.forEach((line, index) => {
    const match = matches[index];
    if (!line.tracking || match?.status !== 'matched' || match.orderKey === null) return;
    pushUnique(links, line.tracking, match.orderKey);
    pushUnique(linkLines, line.tracking, index);
  });
  for (const [tracking, keys] of links) {
    if (keys.length < 2) continue;
    const lineIndexes = linkLines.get(tracking) ?? [];
    collector.add('TRACKING_LINKED_TO_MULTIPLE_ORDERS', {
      scope: 'line',
      file: 'carrier',
      orderKeys: keys,
      lineIndexes,
      carrierRows: lineIndexes.map((index) => lines[index]?.row ?? 0),
      params: { tracking, orders: keys.map((key) => orders.get(key)?.ref ?? key) },
    });
  }

  // Pass 2: propagation through tracking numbers.
  for (const index of pending) {
    const line = lines[index];
    const match = matches[index];
    if (!line || !match) continue;
    const linked = line.tracking ? (links.get(line.tracking) ?? []) : [];
    if (linked.length === 1) {
      Object.assign(match, { status: 'matched', orderKey: linked[0], method: 'propagated' });
      if (line.refs.length > 0) {
        collector.add('MATCHED_BY_TRACKING_ONLY', {
          scope: 'line',
          file: 'carrier',
          orderKeys: [linked[0] ?? ''],
          lineIndexes: [index],
          carrierRows: [line.row],
          params: { reference: line.refRaw ?? '', tracking: line.tracking ?? '' },
        });
      }
    } else if (linked.length > 1) {
      Object.assign(match, { status: 'conflict', candidates: [...linked] });
    } else {
      const hasRef = line.refs.length > 0;
      const hasTracking = line.tracking !== null;
      match.unmatchedReason = !hasRef && !hasTracking ? 'no_keys' : hasRef && hasTracking ? 'unknown_both' : hasRef ? 'unknown_reference' : 'unknown_tracking';
    }
  }

  lines.forEach((line, index) => {
    const match = matches[index];
    if (!match) return;
    if (match.status === 'conflict') {
      collector.add('CONFLICTING_MATCH', {
        scope: 'line',
        file: 'carrier',
        orderKeys: match.candidates,
        lineIndexes: [index],
        carrierRows: [line.row],
        params: {
          orders: match.candidates.map((key) => orders.get(key)?.ref ?? key),
          reference: line.refRaw ?? '',
          tracking: line.tracking ?? '',
        },
      });
    } else if (match.status === 'unmatched') {
      collector.add('UNMATCHED_CARRIER_LINE', {
        scope: 'line',
        file: 'carrier',
        lineIndexes: [index],
        carrierRows: [line.row],
        params: {
          reason: match.unmatchedReason ?? 'no_keys',
          reference: line.refRaw ?? '',
          tracking: line.tracking ?? '',
          beforeOrdersPeriod: Boolean(ordersPeriod && line.date !== null && line.date < ordersPeriod.min),
        },
      });
    }
  });

  return matches;
}
