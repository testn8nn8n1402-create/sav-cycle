import type { CarrierRow } from '../types';
import type { IssueCollector } from './issues';
import type { LineMatch } from './match';

function labelKey(line: CarrierRow): string {
  return line.label ? line.label.trim().toLowerCase().replace(/\s+/g, ' ') : `category:${line.category}`;
}

/**
 * Flags possible duplicate charges WITHOUT removing any line.
 *
 * Two lines are compared when they concern the same parcel (tracking number, or the same order
 * reference when there is no tracking number) and have the same label, amount, currency and date.
 * - Same invoice line id → DUPLICATE_LINE_ID (the same billing line appears twice).
 * - Different or missing ids → POSSIBLE_DUPLICATE_CHARGE (could be a double billing, or several
 *   identical parcels billed without tracking numbers: to be checked by the merchant).
 *
 * Both are blocking for the order concerned: its cost cannot be confirmed until checked.
 * Returns the duplicate group number of each line (null when not part of a group).
 */
export function detectDuplicateCharges(
  lines: readonly CarrierRow[],
  matches: readonly LineMatch[],
  collector: IssueCollector,
): Array<number | null> {
  const groups = new Map<string, number[]>();
  lines.forEach((line, index) => {
    if (line.amount.state !== 'ok') return;
    const parcelKey = line.tracking ? `t:${line.tracking}` : line.refs.length > 0 ? `r:${line.refs.join('+')}` : null;
    if (parcelKey === null) return;
    const signature = [parcelKey, labelKey(line), line.amount.value, line.currency ?? '', line.date ?? ''].join('|');
    const group = groups.get(signature);
    if (group) group.push(index);
    else groups.set(signature, [index]);
  });

  const result: Array<number | null> = lines.map(() => null);
  let groupNumber = 0;
  for (const indexes of groups.values()) {
    if (indexes.length < 2) continue;
    groupNumber += 1;
    for (const index of indexes) result[index] = groupNumber;

    const idKeys = indexes.map((index) => {
      const line = lines[index];
      return line?.lineId ? `${line.invoiceNumber ?? ''}#${line.lineId}` : null;
    });
    const seen = new Set<string>();
    let sameId = false;
    for (const key of idKeys) {
      if (key === null) continue;
      if (seen.has(key)) sameId = true;
      seen.add(key);
    }
    const first = lines[indexes[0] ?? 0];
    const orderKeys = [
      ...new Set(
        indexes.flatMap((index) => {
          const match = matches[index];
          if (!match) return [];
          if (match.status === 'matched' && match.orderKey) return [match.orderKey];
          return match.candidates;
        }),
      ),
    ];
    collector.add(sameId ? 'DUPLICATE_LINE_ID' : 'POSSIBLE_DUPLICATE_CHARGE', {
      scope: 'line',
      file: 'carrier',
      orderKeys,
      lineIndexes: indexes,
      carrierRows: indexes.map((index) => lines[index]?.row ?? 0),
      params: {
        count: indexes.length,
        amount: first && first.amount.state === 'ok' ? first.amount.value : 0,
        currency: first?.currency ?? '',
        label: first?.label ?? '',
        tracking: first?.tracking ?? '',
        reference: first?.refRaw ?? '',
        group: groupNumber,
      },
    });
  }

  // Line ids reused by lines that are NOT identical: the id column is not a unique identifier.
  const byId = new Map<string, number[]>();
  lines.forEach((line, index) => {
    if (!line.lineId) return;
    const key = `${line.invoiceNumber ?? ''}#${line.lineId}`;
    const list = byId.get(key);
    if (list) list.push(index);
    else byId.set(key, [index]);
  });
  const collisions: number[] = [];
  for (const indexes of byId.values()) {
    if (indexes.length < 2) continue;
    const groupsOfId = new Set(indexes.map((index) => result[index]));
    if (groupsOfId.size > 1 || groupsOfId.has(null)) collisions.push(...indexes);
  }
  if (collisions.length > 0) {
    collector.add('LINE_ID_NOT_UNIQUE', {
      scope: 'file',
      file: 'carrier',
      lineIndexes: collisions,
      carrierRows: collisions.map((index) => lines[index]?.row ?? 0),
      params: { count: collisions.length },
    });
  }
  return result;
}
