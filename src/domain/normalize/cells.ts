import { parseAmount, type DecimalSeparator } from '../parsers/amount';
import { normalizeCurrency } from '../parsers/currency';
import { parseDate, type DayMonthOrder } from '../parsers/date';
import type { AmountCell, CellProblem } from '../types';

export interface ParseOptions {
  decimalSeparator: DecimalSeparator;
  dateOrder: DayMonthOrder;
  /** ISO code used when the file has no currency column or the cell is empty. */
  defaultCurrency: string;
}

export function readCell(row: readonly string[], column: number | undefined): string {
  if (column === undefined) return '';
  return (row[column] ?? '').trim();
}

export function toAmountCell(raw: string, decimal: DecimalSeparator, hints: string[]): AmountCell {
  const parsed = parseAmount(raw, decimal);
  if (parsed.kind === 'empty') return { state: 'empty' };
  if (parsed.kind === 'invalid') return { state: 'invalid', raw };
  if (parsed.currencyHint) hints.push(parsed.currencyHint);
  return { state: 'ok', value: parsed.value, rounded: parsed.rounded };
}

export function toDate(raw: string, order: DayMonthOrder, field: string, problems: CellProblem[]): string | null {
  const parsed = parseDate(raw, order);
  if (parsed.kind === 'ok') return parsed.iso;
  if (parsed.kind === 'invalid') problems.push({ type: 'invalid_date', field, raw });
  return null;
}

/**
 * Resolves the currency of a row: currency column first, then a currency written inside an
 * amount cell ("CHF 7.90"), then the default currency chosen at import.
 */
export function resolveCurrency(
  raw: string,
  columnMapped: boolean,
  hints: readonly string[],
  defaultCurrency: string,
  problems: CellProblem[],
): { currency: string | null; source: 'column' | 'default' | 'invalid' } {
  const distinctHints = [...new Set(hints)];
  if (columnMapped && raw !== '') {
    const parsed = normalizeCurrency(raw);
    if (parsed.kind === 'ok') {
      for (const hint of distinctHints) {
        if (hint !== parsed.code) {
          problems.push({ type: 'currency_hint_conflict', field: 'currency', raw, hint, currency: parsed.code });
        }
      }
      return { currency: parsed.code, source: 'column' };
    }
    problems.push({ type: parsed.kind === 'ambiguous' ? 'ambiguous_currency' : 'invalid_currency', field: 'currency', raw });
    return { currency: null, source: 'invalid' };
  }
  if (distinctHints.length === 1) return { currency: distinctHints[0] ?? defaultCurrency, source: 'column' };
  if (distinctHints.length > 1) {
    problems.push({ type: 'invalid_currency', field: 'currency', raw: distinctHints.join(' / ') });
    return { currency: null, source: 'invalid' };
  }
  return { currency: defaultCurrency, source: 'default' };
}
