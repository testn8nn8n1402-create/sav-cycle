import Papa from 'papaparse';

export const MAX_DATA_ROWS = 300_000;
export const MAX_COLUMNS = 500;

export type TableWarning =
  | { code: 'EMPTY_HEADER_RENAMED'; columns: number[] }
  | { code: 'DUPLICATE_HEADER_RENAMED'; names: string[] }
  | { code: 'RAGGED_ROWS'; count: number; sampleRows: number[] }
  | { code: 'MALFORMED_QUOTES'; count: number; sampleRows: number[] };

/** A parsed CSV file: unique header names and rows padded to the header length. */
export interface RawTable {
  headers: string[];
  rows: string[][];
  /** Spreadsheet row number of each data row (the header is row 1). */
  rowNumbers: number[];
  delimiter: string;
  warnings: TableWarning[];
}

export type ParseTableError = 'EMPTY_FILE' | 'NO_DATA_ROWS' | 'TOO_MANY_ROWS' | 'TOO_MANY_COLUMNS' | 'NOT_TABULAR';

export type ParseTableResult = { ok: true; table: RawTable } | { ok: false; error: ParseTableError };

const GUESSABLE_DELIMITERS = [',', ';', '\t', '|'];

function isBlankRow(cells: readonly string[]): boolean {
  return cells.every((cell) => cell.trim() === '');
}

function uniqueHeaders(raw: readonly string[]): { headers: string[]; warnings: TableWarning[] } {
  const warnings: TableWarning[] = [];
  const emptyColumns: number[] = [];
  const duplicated = new Set<string>();
  const seen = new Map<string, number>();
  const headers = raw.map((value, index) => {
    let name = value.replace(/^\uFEFF/, '').trim();
    if (name === '') {
      name = `#${index + 1}`;
      emptyColumns.push(index + 1);
    }
    const key = name.toLowerCase();
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    if (count > 0) {
      duplicated.add(name);
      name = `${name} (${count + 1})`;
    }
    return name;
  });
  if (emptyColumns.length > 0) warnings.push({ code: 'EMPTY_HEADER_RENAMED', columns: emptyColumns });
  if (duplicated.size > 0) warnings.push({ code: 'DUPLICATE_HEADER_RENAMED', names: [...duplicated] });
  return { headers, warnings };
}

/**
 * Parses CSV text into a {@link RawTable}. The delimiter is detected among , ; tab and |,
 * an Excel "sep=;" first line is honoured, quoted fields may contain delimiters and line breaks.
 * Values are kept as strings: typing happens later, field by field, with explicit rules.
 */
export function parseCsvText(input: string, options: { maxRows?: number } = {}): ParseTableResult {
  const maxRows = options.maxRows ?? MAX_DATA_ROWS;
  let text = input.replace(/^\uFEFF/, '');
  if (text.trim() === '') return { ok: false, error: 'EMPTY_FILE' };

  let rowOffset = 0;
  let forcedDelimiter: string | undefined;
  const sepLine = /^sep=(.)\r?\n/i.exec(text);
  if (sepLine) {
    forcedDelimiter = sepLine[1];
    text = text.slice(sepLine[0].length);
    rowOffset = 1;
  }

  const parsed = Papa.parse<string[]>(text, {
    delimiter: forcedDelimiter ?? '',
    delimitersToGuess: GUESSABLE_DELIMITERS,
    skipEmptyLines: false,
    header: false,
  });

  const records = parsed.data;
  const headerIndex = records.findIndex((cells) => !isBlankRow(cells));
  if (headerIndex < 0) return { ok: false, error: 'EMPTY_FILE' };
  const headerCells = records[headerIndex] ?? [];
  if (headerCells.length > MAX_COLUMNS) return { ok: false, error: 'TOO_MANY_COLUMNS' };
  if (headerCells.length < 2) return { ok: false, error: 'NOT_TABULAR' };

  const { headers, warnings } = uniqueHeaders(headerCells);
  const width = headers.length;

  const rows: string[][] = [];
  const rowNumbers: number[] = [];
  const raggedRows: number[] = [];
  for (let index = headerIndex + 1; index < records.length; index += 1) {
    const cells = records[index] ?? [];
    if (isBlankRow(cells)) continue;
    const rowNumber = index + 1 + rowOffset;
    if (cells.length !== width) {
      const extra = cells.slice(width);
      if (cells.length < width || extra.some((cell) => cell.trim() !== '')) raggedRows.push(rowNumber);
    }
    const normalized = cells.length >= width ? cells.slice(0, width) : [...cells, ...Array<string>(width - cells.length).fill('')];
    rows.push(normalized);
    rowNumbers.push(rowNumber);
    if (rows.length > maxRows) return { ok: false, error: 'TOO_MANY_ROWS' };
  }
  if (rows.length === 0) return { ok: false, error: 'NO_DATA_ROWS' };

  if (raggedRows.length > 0) {
    warnings.push({ code: 'RAGGED_ROWS', count: raggedRows.length, sampleRows: raggedRows.slice(0, 10) });
  }
  const quoteErrors = parsed.errors.filter((error) => error.type === 'Quotes');
  if (quoteErrors.length > 0) {
    warnings.push({
      code: 'MALFORMED_QUOTES',
      count: quoteErrors.length,
      sampleRows: quoteErrors
        .slice(0, 10)
        .map((error) => (typeof error.row === 'number' ? error.row + 1 + rowOffset : 0))
        .filter((row) => row > 0),
    });
  }

  return {
    ok: true,
    table: { headers, rows, rowNumbers, delimiter: forcedDelimiter ?? parsed.meta.delimiter, warnings },
  };
}

/** Non-empty values of a column, capped, for detection heuristics and previews. */
export function columnValues(table: RawTable, column: number, limit = 500): string[] {
  const values: string[] = [];
  for (const row of table.rows) {
    const value = row[column];
    if (value !== undefined && value.trim() !== '') {
      values.push(value);
      if (values.length >= limit) break;
    }
  }
  return values;
}
