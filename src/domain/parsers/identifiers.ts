/**
 * Identifier normalization (order references, tracking numbers, invoice line ids).
 * The rules are deliberately conservative: two identifiers are only considered equal when
 * they differ by case, whitespace, a spreadsheet text wrapper or a leading "#".
 */

/** Removes spreadsheet artefacts: ="00123" (Excel formula text), a leading apostrophe, outer quotes. */
export function unwrapSpreadsheetText(raw: string): string {
  let s = raw.trim();
  const formula = /^="(.*)"$/.exec(s);
  if (formula) s = formula[1] ?? '';
  if (s.startsWith("'")) s = s.slice(1);
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) s = s.slice(1, -1);
  return s.trim();
}

/**
 * Detects identifiers corrupted by a spreadsheet: a long tracking number such as
 * 987654321012 saved as "9.87654E+11" has lost its digits and must not be used for matching.
 */
export function isScientificNotation(raw: string): boolean {
  return /^\d+(?:[.,]\d+)?E\+?\d+$/i.test(unwrapSpreadsheetText(raw));
}

/**
 * Order reference key: case-insensitive, whitespace removed, leading "#" removed
 * (Shopify "#1001" ↔ carrier "1001"), leading zeros removed for purely numeric references
 * ("0001001" ↔ "1001").
 */
export function normalizeOrderRef(raw: string): string | null {
  let s = unwrapSpreadsheetText(raw).replace(/\s+/g, '').toUpperCase();
  s = s.replace(/^#+/, '');
  if (/^\d+$/.test(s)) s = s.replace(/^0+(?=\d)/, '');
  return s === '' ? null : s;
}

/** Tracking number key: case-insensitive, whitespace removed ("1Z 999 AA1" ↔ "1Z999AA1"). */
export function normalizeTracking(raw: string): string | null {
  const s = unwrapSpreadsheetText(raw).replace(/\s+/g, '').toUpperCase();
  return s === '' ? null : s;
}

/** Generic identifier (invoice number, line id): trimmed, case preserved. */
export function normalizeIdentifier(raw: string): string | null {
  const s = unwrapSpreadsheetText(raw);
  return s === '' ? null : s;
}

/**
 * Splits a cell that may contain several identifiers ("TRK1, TRK2", "TRK1;TRK2", one per line).
 * Spaces are NOT separators: some tracking numbers contain spaces.
 */
export function splitIdentifierList(raw: string): string[] {
  const text = unwrapSpreadsheetText(raw).trim();
  // "9,87654E+11" is one number damaged by a spreadsheet (decimal comma), not two identifiers.
  if (isScientificNotation(text)) return [text];
  return text
    .split(/[,;|\n\r]+/)
    .map((part) => part.trim())
    .filter((part) => part !== '');
}
