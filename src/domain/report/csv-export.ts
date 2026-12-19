import { formatMinorPlain } from '../money';

/**
 * CSV export with protection against formula injection ("CSV injection").
 *
 * A cell starting with = + - @ (or a tab / carriage return, or their full-width variants) can be
 * executed as a formula by Excel, LibreOffice or Google Sheets. Imported files are untrusted:
 * a reference such as `=HYPERLINK("http://…")` must come out as inert text. Such text cells are
 * prefixed with an apostrophe and every text cell is quoted. Numbers produced by ParcelMargin
 * itself (amounts, counts, ratios) are written as plain numbers so they stay usable.
 */

export type ExportCell =
  | { kind: 'text'; value: string | null }
  | { kind: 'amount'; minor: number | null }
  | { kind: 'integer'; value: number | null }
  | { kind: 'ratio'; value: number | null };

export interface CsvFormat {
  delimiter: ',' | ';';
  decimal: '.' | ',';
  /** UTF-8 byte order mark so that Excel opens accents correctly. */
  bom: boolean;
}

export const CSV_FORMATS = {
  /** Excel in French/German locales: semicolon and decimal comma. */
  excelEurope: { delimiter: ';', decimal: ',', bom: true },
  /** Comma and decimal point (English locales, Google Sheets, scripts). */
  standard: { delimiter: ',', decimal: '.', bom: true },
} as const satisfies Record<string, CsvFormat>;

const FORMULA_TRIGGER = /^[\s]*[=+\-@\t\r\uFF1D\uFF0B\uFF0D\uFF20]/;

/** Neutralizes a text value that a spreadsheet could interpret as a formula. */
export function neutralizeFormula(value: string): string {
  return FORMULA_TRIGGER.test(value) ? `'${value}` : value;
}

function quote(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function encodeNumber(text: string, format: CsvFormat): string {
  return format.decimal === ',' ? text.replace('.', ',') : text;
}

export function encodeCell(cell: ExportCell, format: CsvFormat): string {
  switch (cell.kind) {
    case 'text':
      return cell.value === null || cell.value === '' ? '' : quote(neutralizeFormula(cell.value));
    case 'amount':
      return cell.minor === null ? '' : formatMinorPlain(cell.minor, format.decimal);
    case 'integer':
      return cell.value === null ? '' : String(Math.trunc(cell.value));
    case 'ratio':
      return cell.value === null || !Number.isFinite(cell.value) ? '' : encodeNumber(cell.value.toFixed(4), format);
  }
}

/** Builds the CSV text (CRLF line endings, as expected by spreadsheet software). */
export function encodeCsv(headers: readonly string[], rows: readonly (readonly ExportCell[])[], format: CsvFormat): string {
  const lines = [headers.map((header) => quote(neutralizeFormula(header))).join(format.delimiter)];
  for (const row of rows) lines.push(row.map((cell) => encodeCell(cell, format)).join(format.delimiter));
  return (format.bom ? '\uFEFF' : '') + lines.join('\r\n') + '\r\n';
}

export const text = (value: string | null | undefined): ExportCell => ({ kind: 'text', value: value ?? null });
export const amount = (minor: number | null | undefined): ExportCell => ({ kind: 'amount', minor: minor ?? null });
export const integer = (value: number | null | undefined): ExportCell => ({ kind: 'integer', value: value ?? null });
export const ratio = (value: number | null | undefined): ExportCell => ({ kind: 'ratio', value: value ?? null });
