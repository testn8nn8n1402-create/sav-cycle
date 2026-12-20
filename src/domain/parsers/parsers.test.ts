import { describe, expect, it } from 'vitest';
import { detectDecimalSeparator, parseAmount } from './amount';
import { classifyCharge } from './charge-category';
import { acceptsDollarSign, currencyInHeader, normalizeCurrency } from './currency';
import { detectDayMonthOrder, isoWeekKey, isoWeekStart, parseDate } from './date';
import { isCancelledValue } from './flags';
import {
  isScientificNotation,
  normalizeOrderRef,
  normalizeTracking,
  splitIdentifierList,
  unwrapSpreadsheetText,
} from './identifiers';

const ok = (value: number, currencyHint: string | null = null, rounded = false) => ({ kind: 'ok', value, currencyHint, rounded });

describe('parseAmount', () => {
  it.each([
    ['12.50', 'dot', 1250],
    ['12,50', 'comma', 1250],
    ['0.5', 'dot', 50],
    ['.75', 'dot', 75],
    ['7', 'dot', 700],
    ['1,234.50', 'dot', 123450],
    ['1.234,50', 'comma', 123450],
    ["1'234.50", 'dot', 123450],
    ['1’234.50', 'dot', 123450],
    ['1 234,50', 'comma', 123450],
    ['1\u202f234,50', 'comma', 123450],
    ['-12.50', 'dot', -1250],
    ['−12.50', 'dot', -1250],
    ['(12.50)', 'dot', -1250],
    ['12.50-', 'dot', -1250],
    ['+3.00', 'dot', 300],
    ['="12.50"', 'dot', 1250],
    ["'12.50", 'dot', 1250],
    ['0.00', 'dot', 0],
    ['-0.00', 'dot', 0],
  ] as const)('parses %s (%s)', (raw, decimal, expected) => {
    expect(parseAmount(raw, decimal)).toEqual(ok(expected));
  });

  it('extracts a currency written in the cell', () => {
    expect(parseAmount('CHF 12.50', 'dot')).toEqual(ok(1250, 'CHF'));
    expect(parseAmount('12,50 €', 'comma')).toEqual(ok(1250, 'EUR'));
    expect(parseAmount('Fr. 7.90', 'dot')).toEqual(ok(790, 'CHF'));
    expect(parseAmount('-€4.50', 'dot')).toEqual(ok(-450, 'EUR'));
  });

  it('reads US dollar amounts and leaves the bare "$" to the row currency', () => {
    const dollar = (value: number) => ({ ...ok(value), dollarSign: true });
    expect(parseAmount('$9.12', 'dot')).toEqual(dollar(912));
    expect(parseAmount('$ 12.00', 'dot')).toEqual(dollar(1200));
    expect(parseAmount('$1,012.40', 'dot')).toEqual(dollar(101240));
    expect(parseAmount('-$4.50', 'dot')).toEqual(dollar(-450));
    expect(parseAmount('($4.50)', 'dot')).toEqual(dollar(-450));
    expect(parseAmount('US$ 9.12', 'dot')).toEqual(ok(912, 'USD'));
    expect(parseAmount('9,12 $US', 'comma')).toEqual(ok(912, 'USD'));
    expect(parseAmount('12,50 $ CA', 'comma')).toEqual(ok(1250, 'CAD'));
    expect(parseAmount('AU$ 5.00', 'dot')).toEqual(ok(500, 'AUD'));
  });

  it('rounds half away from zero beyond two decimals and reports it', () => {
    expect(parseAmount('8.455', 'dot')).toEqual(ok(846, null, true));
    expect(parseAmount('8.454', 'dot')).toEqual(ok(845, null, true));
    expect(parseAmount('-8.455', 'dot')).toEqual(ok(-846, null, true));
    expect(parseAmount('8.500', 'dot')).toEqual(ok(850, null, false));
  });

  it('returns empty for blank cells', () => {
    expect(parseAmount('', 'dot')).toEqual({ kind: 'empty' });
    expect(parseAmount('   ', 'comma')).toEqual({ kind: 'empty' });
  });

  it.each([
    ['N/A', 'dot'],
    ['abc', 'dot'],
    ['12,50', 'dot'], // comma decimals while the column uses dots: never silently read as 1250
    ['1.2.3', 'dot'],
    ['12.5.0', 'comma'],
    ['1,23,4', 'dot'],
    ['-', 'dot'],
    ['1.5E+3', 'dot'],
  ] as const)('rejects %s (%s)', (raw, decimal) => {
    expect(parseAmount(raw, decimal).kind).toBe('invalid');
  });

  it('flags unknown currencies and absurd magnitudes', () => {
    expect(parseAmount('XYZ 12.00', 'dot')).toEqual({ kind: 'invalid', reason: 'currency' });
    expect(parseAmount('1000000000000', 'dot')).toEqual({ kind: 'invalid', reason: 'too_large' });
  });
});

describe('detectDecimalSeparator', () => {
  it('detects comma decimals', () => {
    expect(detectDecimalSeparator(['12,50', '7,90', '1.234,00'], 'dot').separator).toBe('comma');
  });
  it('detects dot decimals', () => {
    expect(detectDecimalSeparator(['12.50', '7.9', '1,234.00'], 'comma').separator).toBe('dot');
  });
  it('does not vote on ambiguous values and uses the fallback', () => {
    const detection = detectDecimalSeparator(['1,234', '12', '5'], 'comma');
    expect(detection).toEqual({ separator: 'comma', evidence: { dot: 0, comma: 0 }, usedFallback: true });
  });
  it('treats repeated separators as thousands separators', () => {
    expect(detectDecimalSeparator(['1.234.567'], 'dot').separator).toBe('comma');
  });
});

describe('parseDate', () => {
  it.each([
    ['2026-09-15', 'dmy', '2026-09-15'],
    ['2026-09-15 14:32:10 +0200', 'mdy', '2026-09-15'],
    ['2026-09-15T23:59:59Z', 'dmy', '2026-09-15'],
    ['2026/9/5', 'dmy', '2026-09-05'],
    ['20260915', 'dmy', '2026-09-15'],
    ['15.09.2026', 'dmy', '2026-09-15'],
    ['15/09/2026 08:00', 'dmy', '2026-09-15'],
    ['03/04/2026', 'dmy', '2026-04-03'],
    ['03/04/2026', 'mdy', '2026-03-04'],
    ['15.09.26', 'dmy', '2026-09-15'],
    ['46000', 'dmy', '2025-12-09'],
    ['15 sept. 2026', 'dmy', '2026-09-15'],
    ['15. September 2026', 'dmy', '2026-09-15'],
    ['1 décembre 2026', 'dmy', '2026-12-01'],
    ['Sep 15, 2026', 'dmy', '2026-09-15'],
    ['29.02.2028', 'dmy', '2028-02-29'],
  ] as const)('parses %s (%s)', (raw, order, iso) => {
    expect(parseDate(raw, order)).toEqual({ kind: 'ok', iso });
  });

  it.each(['31.02.2026', '2026-13-01', '15/09', 'hier', '29.02.2027', '12345'])('rejects %s', (raw) => {
    expect(parseDate(raw, 'dmy').kind).toBe('invalid');
  });

  it('returns empty for blank cells', () => {
    expect(parseDate('  ', 'dmy')).toEqual({ kind: 'empty' });
  });
});

describe('detectDayMonthOrder', () => {
  it('uses values whose first number exceeds 12', () => {
    expect(detectDayMonthOrder(['01/02/2026', '15/02/2026'], 'mdy')).toEqual({ order: 'dmy', ambiguous: false, inconsistent: false });
  });
  it('uses values whose second number exceeds 12', () => {
    expect(detectDayMonthOrder(['02/15/2026'], 'dmy')).toEqual({ order: 'mdy', ambiguous: false, inconsistent: false });
  });
  it('reports ambiguity', () => {
    expect(detectDayMonthOrder(['01/02/2026', '03/04/2026'], 'dmy')).toEqual({ order: 'dmy', ambiguous: true, inconsistent: false });
  });
  it('reports inconsistent columns', () => {
    expect(detectDayMonthOrder(['15/02/2026', '02/15/2026'], 'dmy').inconsistent).toBe(true);
  });
});

describe('ISO weeks', () => {
  it('computes ISO week keys across year boundaries', () => {
    expect(isoWeekKey('2026-09-15')).toBe('2026-W38');
    expect(isoWeekKey('2027-01-01')).toBe('2026-W53');
    expect(isoWeekKey('2026-01-01')).toBe('2026-W01');
    expect(isoWeekKey('2024-12-30')).toBe('2025-W01');
  });
  it('computes the Monday of the week', () => {
    expect(isoWeekStart('2026-09-15')).toBe('2026-09-14');
    expect(isoWeekStart('2026-09-14')).toBe('2026-09-14');
    expect(isoWeekStart('2026-09-20')).toBe('2026-09-14');
  });
});

describe('normalizeCurrency', () => {
  it.each([
    ['CHF', 'CHF'],
    ['chf', 'CHF'],
    ['Fr.', 'CHF'],
    ['SFr.', 'CHF'],
    ['€', 'EUR'],
    ['eur', 'EUR'],
    ['£', 'GBP'],
    ['US$', 'USD'],
    [' usd ', 'USD'],
  ])('normalizes %s', (raw, code) => {
    expect(normalizeCurrency(raw)).toEqual({ kind: 'ok', code });
  });
  it('never guesses a bare dollar sign', () => {
    expect(normalizeCurrency('$').kind).toBe('ambiguous');
    expect(acceptsDollarSign('USD')).toBe(true);
    expect(acceptsDollarSign('CAD')).toBe(true);
    expect(acceptsDollarSign('CHF')).toBe(false);
    expect(acceptsDollarSign('EUR')).toBe(false);
  });
  it.each([
    ['Betrag CHF', 'CHF'],
    ['Montant HT (€)', 'EUR'],
    ['Amount (USD)', 'USD'],
    ['Total US$', 'USD'],
    ['Net Charge Amount', null],
    ['Total ($)', null],
    ['ALL charges', null],
    ['Montant EUR / CHF', null],
    ['Montant ttc', null],
  ])('reads the currency named in the header "%s"', (header, code) => {
    expect(currencyInHeader(header)).toBe(code);
  });
  it('rejects unknown codes', () => {
    expect(normalizeCurrency('XYZ').kind).toBe('invalid');
    expect(normalizeCurrency('francs').kind).toBe('invalid');
  });
});

describe('identifiers', () => {
  it('normalizes order references', () => {
    expect(normalizeOrderRef('#1001')).toBe('1001');
    expect(normalizeOrderRef(' 1001 ')).toBe('1001');
    expect(normalizeOrderRef('0001001')).toBe('1001');
    expect(normalizeOrderRef('so-1001')).toBe('SO-1001');
    expect(normalizeOrderRef('="001001"')).toBe('1001');
    expect(normalizeOrderRef('#')).toBeNull();
    expect(normalizeOrderRef('')).toBeNull();
    expect(normalizeOrderRef('0')).toBe('0');
  });
  it('normalizes tracking numbers without losing letters', () => {
    expect(normalizeTracking('1z 999 aa1 01 2345 6784')).toBe('1Z999AA10123456784');
    expect(normalizeTracking("'00340434161094042557")).toBe('00340434161094042557');
  });
  it('splits identifier lists on , ; | and line breaks but not on spaces', () => {
    expect(splitIdentifierList('TRK1, TRK2;TRK3|TRK4\nTRK5')).toEqual(['TRK1', 'TRK2', 'TRK3', 'TRK4', 'TRK5']);
    expect(splitIdentifierList('1Z 999 AA1')).toEqual(['1Z 999 AA1']);
    // a number in scientific notation written with a decimal comma stays one (damaged) value
    expect(splitIdentifierList('9,87654E+11')).toEqual(['9,87654E+11']);
  });
  it('detects identifiers corrupted by scientific notation', () => {
    expect(isScientificNotation('9.87654E+11')).toBe(true);
    expect(isScientificNotation('9,87654E+11')).toBe(true);
    expect(isScientificNotation('PA123456789CH')).toBe(false);
  });
  it('unwraps spreadsheet text wrappers', () => {
    expect(unwrapSpreadsheetText('="00123"')).toBe('00123');
    expect(unwrapSpreadsheetText("'00123")).toBe('00123');
    expect(unwrapSpreadsheetText('"abc"')).toBe('abc');
  });
});

describe('classifyCharge', () => {
  it.each([
    ['Tarif de base', 'base'],
    ['Frais de port', 'base'],
    ['Colis Eco', 'base'],
    ['Shipping charge', 'base'],
    ['Surcharge carburant', 'fuel'],
    ['Fuel surcharge', 'fuel'],
    ['Avoir sur supplément carburant', 'fuel'],
    ['Supplément zone éloignée', 'surcharge'],
    ["Correction d'adresse", 'surcharge'],
    ['Supplément livraison samedi', 'surcharge'],
    ['Residential delivery', 'surcharge'],
    ['Frais de dédouanement', 'surcharge'],
    ['Retour colis', 'return'],
    ['Return label', 'return'],
    ["Droits et taxes à l'importation", 'duties'],
    ['Import VAT', 'duties'],
    ["TVA à l'importation", 'duties'],
    ['TVA 8.1%', 'vat'],
    ['MwSt.', 'vat'],
    // United States (FedEx / UPS / USPS style)
    ['Transportation Charge', 'base'],
    ['Postage', 'base'],
    ['FedEx Home Delivery', 'base'],
    ['Residential Delivery Charge', 'surcharge'],
    ['Delivery Area Surcharge', 'surcharge'],
    ['Declared Value Charge', 'surcharge'],
    ['Adult Signature Required', 'surcharge'],
    // France (Colissimo / Chronopost style): the signature variants are products, not options
    ['Colissimo Domicile sans signature', 'base'],
    ['Colissimo Domicile avec signature', 'base'],
    ['Chronopost 13', 'base'],
    ['Supplément hors normes', 'surcharge'],
    ['Taxe gazole', 'fuel'],
    // Switzerland / Germany: compound words
    ['PostPac Priority', 'base'],
    ['Treibstoffzuschlag', 'fuel'],
    ['Sperrgutzuschlag', 'surcharge'],
    ['Samstagszustellung', 'surcharge'],
    ['Avoir', 'unclassified'],
    ['', 'unclassified'],
  ] as const)('classifies "%s" as %s', (label, category) => {
    expect(classifyCharge(label)).toBe(category);
  });
});

describe('isCancelledValue', () => {
  it.each([
    ['2026-09-15 10:00:00 +0200', true],
    ['cancelled', true],
    ['Annulée', true],
    ['storniert', true],
    ['true', true],
    ['oui', true],
    ['', false],
    ['false', false],
    ['completed', false],
    ['Livré', false],
    ['paid', false],
  ] as const)('%s → %s', (raw, expected) => {
    expect(isCancelledValue(raw)).toBe(expected);
  });
});
