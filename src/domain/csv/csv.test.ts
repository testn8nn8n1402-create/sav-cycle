import { describe, expect, it } from 'vitest';
import { decodeBytes } from './decode';
import { parseCsvText } from './parse';

function parseOk(text: string) {
  const result = parseCsvText(text);
  if (!result.ok) throw new Error(`parse failed: ${result.error}`);
  return result.table;
}

describe('decodeBytes', () => {
  it('decodes UTF-8 with and without BOM', () => {
    const plain = new TextEncoder().encode('Réf;Montant\n1;2');
    expect(decodeBytes(plain)).toMatchObject({ ok: true, encoding: 'utf-8', hadBom: false, text: 'Réf;Montant\n1;2' });
    const withBom = new Uint8Array([0xef, 0xbb, 0xbf, ...plain]);
    expect(decodeBytes(withBom)).toMatchObject({ ok: true, encoding: 'utf-8', hadBom: true, text: 'Réf;Montant\n1;2' });
  });

  it('falls back to Windows-1252 for legacy Excel exports', () => {
    // "Référence" encoded in Windows-1252: é = 0xE9
    const bytes = new Uint8Array([0x52, 0xe9, 0x66, 0xe9, 0x72, 0x65, 0x6e, 0x63, 0x65]);
    expect(decodeBytes(bytes)).toMatchObject({ ok: true, encoding: 'windows-1252', text: 'Référence' });
  });

  it('decodes UTF-16 LE with BOM', () => {
    const text = 'a\tb';
    const bytes = new Uint8Array(2 + text.length * 2);
    bytes[0] = 0xff;
    bytes[1] = 0xfe;
    [...text].forEach((char, index) => {
      bytes[2 + index * 2] = char.charCodeAt(0);
      bytes[3 + index * 2] = 0;
    });
    expect(decodeBytes(bytes)).toMatchObject({ ok: true, encoding: 'utf-16le', text: 'a\tb' });
  });

  it('rejects spreadsheets, binaries and empty files', () => {
    expect(decodeBytes(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14]))).toEqual({ ok: false, error: 'SPREADSHEET_FILE' });
    expect(decodeBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x00, 0x01]))).toEqual({ ok: false, error: 'BINARY_FILE' });
    expect(decodeBytes(new Uint8Array([]))).toEqual({ ok: false, error: 'EMPTY_FILE' });
  });
});

describe('parseCsvText', () => {
  it('detects comma, semicolon, tab and pipe delimiters', () => {
    expect(parseOk('a,b\n1,2').delimiter).toBe(',');
    expect(parseOk('a;b\n1,5;2,5').delimiter).toBe(';');
    expect(parseOk('a\tb\n1\t2').delimiter).toBe('\t');
    expect(parseOk('a|b\n1|2').delimiter).toBe('|');
  });

  it('reads a French semicolon export with decimal commas and a final line break', () => {
    // Typical PrestaShop / Excel FR file: no comma in the header, one decimal comma per amount.
    const text = 'id_commande;reference;date_add;total_frais_port_ttc;devise\r\n1;XKBKNABJK;01/09/2026;7,90;EUR\r\n2;OHSATSERP;03/09/2026;0,00;EUR\r\n\r\n';
    const table = parseOk(text);
    expect(table.delimiter).toBe(';');
    expect(table.headers).toEqual(['id_commande', 'reference', 'date_add', 'total_frais_port_ttc', 'devise']);
    expect(table.rows[0]).toEqual(['1', 'XKBKNABJK', '01/09/2026', '7,90', 'EUR']);
    expect(table.warnings).toEqual([]);
  });

  it('keeps the comma when only some text cells contain semicolons', () => {
    const table = parseOk('ref,note,amount\n1001,red; large,7.90\n1002,plain,5.00\n');
    expect(table.delimiter).toBe(',');
    expect(table.rows[0]).toEqual(['1001', 'red; large', '7.90']);
  });

  it('accepts a trailing delimiter on data rows without warning', () => {
    const table = parseOk('ref;amount\n1;7,90;\n2;5,00;\n');
    expect(table.delimiter).toBe(';');
    expect(table.rows).toEqual([
      ['1', '7,90'],
      ['2', '5,00'],
    ]);
    expect(table.warnings).toEqual([]);
  });

  it('keeps quoted delimiters and line breaks inside a field', () => {
    const table = parseOk('ref,note\n1001,"Hello, world"\n1002,"two\nlines"\n');
    expect(table.rows).toEqual([
      ['1001', 'Hello, world'],
      ['1002', 'two\nlines'],
    ]);
    expect(table.rowNumbers).toEqual([2, 3]);
  });

  it('honours an Excel "sep=" line and keeps spreadsheet row numbers', () => {
    const table = parseOk('sep=;\nref;amount\n1;2\n\n3;4');
    expect(table.delimiter).toBe(';');
    expect(table.headers).toEqual(['ref', 'amount']);
    expect(table.rows).toEqual([
      ['1', '2'],
      ['3', '4'],
    ]);
    // row 1 = sep line, row 2 = header, row 5 = blank line skipped
    expect(table.rowNumbers).toEqual([3, 5]);
  });

  it('strips a BOM and renames empty or duplicated headers', () => {
    const table = parseOk('\uFEFFName,,Name\n1,2,3');
    expect(table.headers).toEqual(['Name', '#2', 'Name (2)']);
    expect(table.warnings.map((w) => w.code)).toEqual(['EMPTY_HEADER_RENAMED', 'DUPLICATE_HEADER_RENAMED']);
  });

  it('pads short rows and reports ragged rows', () => {
    const table = parseOk('a,b,c\n1,2\n1,2,3,4\n1,2,3,');
    expect(table.rows).toEqual([
      ['1', '2', ''],
      ['1', '2', '3'],
      ['1', '2', '3'],
    ]);
    const ragged = table.warnings.find((w) => w.code === 'RAGGED_ROWS');
    expect(ragged).toEqual({ code: 'RAGGED_ROWS', count: 2, sampleRows: [2, 3] });
  });

  it('rejects empty files, header-only files and single-column files', () => {
    expect(parseCsvText('   \n ')).toEqual({ ok: false, error: 'EMPTY_FILE' });
    expect(parseCsvText('a,b\n')).toEqual({ ok: false, error: 'NO_DATA_ROWS' });
    expect(parseCsvText('just one column\nvalue')).toEqual({ ok: false, error: 'NOT_TABULAR' });
  });

  it('enforces the row limit', () => {
    expect(parseCsvText('a,b\n1,2\n3,4\n5,6', { maxRows: 2 })).toEqual({ ok: false, error: 'TOO_MANY_ROWS' });
  });
});
