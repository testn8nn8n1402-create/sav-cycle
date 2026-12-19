import { decodeBytes, type TextEncodingName } from '../domain/csv/decode';
import { parseCsvText } from '../domain/csv/parse';
import type { FileSource } from './files';

/** Larger files are refused before being read (the browser keeps them in memory). */
export const MAX_FILE_BYTES = 200 * 1024 * 1024;

export type ReadFileError =
  | 'TOO_LARGE'
  | 'READ_ERROR'
  | 'SPREADSHEET_FILE'
  | 'BINARY_FILE'
  | 'EMPTY_FILE'
  | 'NO_DATA_ROWS'
  | 'TOO_MANY_ROWS'
  | 'TOO_MANY_COLUMNS'
  | 'NOT_TABULAR';

/** Reads a user-selected file locally (File API): decoding, validation and CSV parsing. */
export async function readCsvFile(file: File): Promise<{ ok: true; source: FileSource } | { ok: false; error: ReadFileError }> {
  if (file.size > MAX_FILE_BYTES) return { ok: false, error: 'TOO_LARGE' };
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return { ok: false, error: 'READ_ERROR' };
  }
  const decoded = decodeBytes(bytes);
  if (!decoded.ok) return { ok: false, error: decoded.error };
  const parsed = parseCsvText(decoded.text);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  return { ok: true, source: { fileName: file.name, size: file.size, encoding: decoded.encoding, table: parsed.table } };
}

export const ENCODING_LABELS: Record<TextEncodingName, string> = {
  'utf-8': 'UTF-8',
  'utf-16le': 'UTF-16 LE',
  'utf-16be': 'UTF-16 BE',
  'windows-1252': 'Windows-1252',
};

export function formatBytes(bytes: number, locale: string): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: unit === 0 ? 0 : 1 }).format(value)} ${units[unit]}`;
}
