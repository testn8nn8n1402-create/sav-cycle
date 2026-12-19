export type TextEncodingName = 'utf-8' | 'utf-16le' | 'utf-16be' | 'windows-1252';

export type DecodeResult =
  | { ok: true; text: string; encoding: TextEncodingName; hadBom: boolean }
  | { ok: false; error: 'SPREADSHEET_FILE' | 'BINARY_FILE' | 'EMPTY_FILE' };

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((value, index) => bytes[index] === value);
}

/**
 * Decodes the raw bytes of an uploaded file.
 *
 * Exports produced by Excel or by e-commerce back-offices are not always UTF-8:
 * - UTF-8 with or without BOM (most platforms),
 * - UTF-16 with BOM ("Unicode text" export of Excel),
 * - Windows-1252 ("CSV (séparateur : point-virgule)" in a French Excel).
 * Invalid UTF-8 falls back to Windows-1252 so that "é" is not turned into "�".
 */
export function decodeBytes(bytes: Uint8Array): DecodeResult {
  if (bytes.length === 0) return { ok: false, error: 'EMPTY_FILE' };

  // XLSX/ODS are ZIP archives ("PK\x03\x04"); legacy XLS is an OLE container.
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) || startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0])) {
    return { ok: false, error: 'SPREADSHEET_FILE' };
  }

  if (startsWith(bytes, [0xef, 0xbb, 0xbf])) {
    return { ok: true, text: new TextDecoder('utf-8').decode(bytes.subarray(3)), encoding: 'utf-8', hadBom: true };
  }
  if (startsWith(bytes, [0xff, 0xfe])) {
    return { ok: true, text: new TextDecoder('utf-16le').decode(bytes.subarray(2)), encoding: 'utf-16le', hadBom: true };
  }
  if (startsWith(bytes, [0xfe, 0xff])) {
    return { ok: true, text: new TextDecoder('utf-16be').decode(bytes.subarray(2)), encoding: 'utf-16be', hadBom: true };
  }

  // NUL bytes in the first kilobytes mean a binary file (PDF, image, archive…).
  const probe = bytes.subarray(0, Math.min(bytes.length, 8192));
  let nulCount = 0;
  for (const byte of probe) if (byte === 0) nulCount += 1;
  if (nulCount > 0) return { ok: false, error: 'BINARY_FILE' };

  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { ok: true, text, encoding: 'utf-8', hadBom: false };
  } catch {
    return { ok: true, text: new TextDecoder('windows-1252').decode(bytes), encoding: 'windows-1252', hadBom: false };
  }
}
