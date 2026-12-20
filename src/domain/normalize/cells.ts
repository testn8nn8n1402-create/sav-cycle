import { parseAmount, type DecimalSeparator } from '../parsers/amount';
import { acceptsDollarSign, DOLLAR_SIGN, normalizeCurrency } from '../parsers/currency';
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

/** Parses an amount cell; a currency written in it is added to `hints` (ISO code, or "$"). */
export function toAmountCell(raw: string, decimal: DecimalSeparator, hints: string[]): AmountCell {
  const parsed = parseAmount(raw, decimal);
  if (parsed.kind === 'empty') return { state: 'empty' };
  if (parsed.kind === 'invalid') return { state: 'invalid', raw };
  if (parsed.currencyHint) hints.push(parsed.currencyHint);
  if (parsed.dollarSign) hints.push(DOLLAR_SIGN);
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
 * amount cell ("CHF 7.90"), then the default currency chosen at import. A bare "$" in an amount
 * only says "some dollar": it is accepted when the resolved currency is a dollar currency
 * (USD, CAD…) and makes the currency unusable otherwise.
 */
export function resolveCurrency(
  raw: string,
  columnMapped: boolean,
  hints: readonly string[],
  defaultCurrency: string,
  problems: CellProblem[],
): { currency: string | null; source: 'column' | 'default' | 'invalid' } {
  const distinctHints = [...new Set(hints)];
  const dollarSign = distinctHints.includes(DOLLAR_SIGN);
  const codes = distinctHints.filter((hint) => hint !== DOLLAR_SIGN);
  if (columnMapped && raw !== '') {
    const parsed = normalizeCurrency(raw);
    if (parsed.kind === 'ok') {
      for (const hint of codes) {
        if (hint !== parsed.code) {
          problems.push({ type: 'currency_hint_conflict', field: 'currency', raw, hint, currency: parsed.code });
        }
      }
      if (dollarSign && !acceptsDollarSign(parsed.code)) {
        problems.push({ type: 'currency_hint_conflict', field: 'currency', raw, hint: DOLLAR_SIGN, currency: parsed.code });
      }
      return { currency: parsed.code, source: 'column' };
    }
    problems.push({ type: parsed.kind === 'ambiguous' ? 'ambiguous_currency' : 'invalid_currency', field: 'currency', raw });
    return { currency: null, source: 'invalid' };
  }
  const [code] = codes;
  if (codes.length > 1 || (code !== undefined && dollarSign && !acceptsDollarSign(code))) {
    problems.push({ type: 'invalid_currency', field: 'currency', raw: distinctHints.join(' / ') });
    return { currency: null, source: 'invalid' };
  }
  if (code !== undefined) return { currency: code, source: 'column' };
  if (dollarSign && !acceptsDollarSign(defaultCurrency)) {
    problems.push({ type: 'ambiguous_currency', field: 'currency', raw: DOLLAR_SIGN });
    return { currency: null, source: 'invalid' };
  }
  return { currency: defaultCurrency, source: 'default' };
}
