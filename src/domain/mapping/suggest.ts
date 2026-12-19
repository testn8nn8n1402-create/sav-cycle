import { columnValues, type RawTable } from '../csv/parse';
import { detectDecimalSeparator, parseAmount } from '../parsers/amount';
import { normalizeCurrency } from '../parsers/currency';
import { parseDate } from '../parsers/date';
import type { ColumnMapping, FieldDefinition } from './fields';
import { isLikelyPersonalDataColumn, normalizeHeader } from './headers';

/** Minimum score for a column to be suggested automatically. */
export const SUGGESTION_THRESHOLD = 50;

/**
 * Score of a header for a field, from 0 to 100.
 * Exact synonyms score highest (earlier synonyms win ties); a synonym contained in the header
 * as whole words scores between 55 and 90 depending on how specific the match is.
 */
export function headerScore<F extends string>(header: string, field: FieldDefinition<F>): number {
  const h = normalizeHeader(header);
  if (h === '') return 0;
  const compact = h.replace(/ /g, '');
  for (const [index, synonym] of field.synonyms.entries()) {
    if (h === synonym || compact === synonym.replace(/ /g, '')) return 100 - index * 0.1;
  }
  const tokens = h.split(' ');
  if (field.excludeWords?.some((word) => (word.includes(' ') ? h.includes(word) : tokens.includes(word)))) return 0;
  let best = 0;
  for (const synonym of field.synonyms) {
    if (` ${h} `.includes(` ${synonym} `)) {
      best = Math.max(best, 55 + Math.round((35 * synonym.length) / h.length));
    }
  }
  return best;
}

function plausibility<F extends string>(values: string[], field: FieldDefinition<F>): number {
  if (values.length === 0) return 1;
  let ok = 0;
  switch (field.kind) {
    case 'amount': {
      const decimal = detectDecimalSeparator(values, 'dot').separator;
      for (const value of values) if (parseAmount(value, decimal).kind === 'ok') ok += 1;
      break;
    }
    case 'date':
      for (const value of values) {
        if (parseDate(value, 'dmy').kind === 'ok' || parseDate(value, 'mdy').kind === 'ok') ok += 1;
      }
      break;
    case 'currency':
      for (const value of values) if (normalizeCurrency(value).kind === 'ok') ok += 1;
      break;
    default:
      return 1;
  }
  return ok / values.length;
}

export interface MappingSuggestion<F extends string> {
  mapping: ColumnMapping<F>;
  /** Score of each suggested field, for display ("détecté automatiquement"). */
  scores: Partial<Record<F, number>>;
}

/**
 * Suggests a column for each field. Each column serves at most one field, columns that look
 * like personal data are never suggested, and typed fields (amounts, dates, currencies) are only
 * suggested when at least half of the sample values actually parse.
 */
export function suggestMapping<F extends string>(
  table: RawTable,
  fields: readonly FieldDefinition<F>[],
): MappingSuggestion<F> {
  const candidates: Array<{ field: F; column: number; score: number; required: boolean }> = [];
  table.headers.forEach((header, column) => {
    if (isLikelyPersonalDataColumn(header)) return;
    const sample = columnValues(table, column, 200);
    for (const field of fields) {
      let score = headerScore(header, field);
      if (score < SUGGESTION_THRESHOLD) continue;
      if (plausibility(sample, field) < 0.5) score *= 0.3;
      if (score >= SUGGESTION_THRESHOLD) candidates.push({ field: field.id, column, score, required: field.required });
    }
  });
  candidates.sort(
    (a, b) => b.score - a.score || Number(b.required) - Number(a.required) || a.column - b.column,
  );
  const mapping: ColumnMapping<F> = {};
  const scores: Partial<Record<F, number>> = {};
  const usedColumns = new Set<number>();
  for (const candidate of candidates) {
    if (mapping[candidate.field] !== undefined || usedColumns.has(candidate.column)) continue;
    mapping[candidate.field] = candidate.column;
    scores[candidate.field] = Math.round(candidate.score);
    usedColumns.add(candidate.column);
  }
  return { mapping, scores };
}
