import { detectCarrierOptions, detectOrdersOptions, FALLBACK_CURRENCY } from '../domain/auto-import';
import type { TextEncodingName } from '../domain/csv/decode';
import { columnValues, type RawTable } from '../domain/csv/parse';
import { CARRIER_FIELDS, ORDER_FIELDS, type CarrierField, type ColumnMapping, type OrderField } from '../domain/mapping/fields';
import { suggestMapping } from '../domain/mapping/suggest';
import type { CarrierParseOptions, OrdersParseOptions } from '../domain/normalize/normalize';
import { normalizeCurrency } from '../domain/parsers/currency';
import type { CarrierImport, DetectedParseOptions, OrdersImport } from '../domain/pipeline';

/** An imported CSV file, decoded and parsed in the browser. */
export interface FileSource {
  fileName: string;
  size: number;
  encoding: TextEncodingName;
  table: RawTable;
}

/** Format options the user changed by hand: they are no longer replaced by the detection. */
export interface TouchedOptions {
  decimalSeparator: boolean;
  dateOrder: boolean;
  defaultCurrency: boolean;
}

export interface LoadedFile<F extends string, O> {
  source: FileSource;
  mapping: ColumnMapping<F>;
  /** Mapping suggested by the auto-detection (to show which fields were "detected"). */
  suggested: ColumnMapping<F>;
  detected: DetectedParseOptions;
  options: O;
  touched: TouchedOptions;
  /** True when a mapping remembered on this device was applied. */
  presetApplied: boolean;
}

export type OrdersFile = LoadedFile<OrderField, OrdersParseOptions>;
export type CarrierFile = LoadedFile<CarrierField, CarrierParseOptions>;
export type FileKind = 'orders' | 'carrier';

const UNTOUCHED: TouchedOptions = { decimalSeparator: false, dateOrder: false, defaultCurrency: false };

function refreshed<O extends OrdersParseOptions>(options: O, touched: TouchedOptions, detected: DetectedParseOptions): O {
  return {
    ...options,
    decimalSeparator: touched.decimalSeparator ? options.decimalSeparator : detected.decimalSeparator,
    dateOrder: touched.dateOrder ? options.dateOrder : detected.dateOrder,
    defaultCurrency: touched.defaultCurrency ? options.defaultCurrency : (detected.currency ?? FALLBACK_CURRENCY),
  };
}

export function createOrdersFile(source: FileSource, preset: ColumnMapping<OrderField> | null): OrdersFile {
  const suggested = suggestMapping(source.table, ORDER_FIELDS).mapping;
  const mapping = preset ?? suggested;
  const detected = detectOrdersOptions(source.table, mapping);
  const options: OrdersParseOptions = refreshed(
    { decimalSeparator: detected.decimalSeparator, dateOrder: detected.dateOrder, defaultCurrency: FALLBACK_CURRENCY },
    UNTOUCHED,
    detected,
  );
  return { source, mapping, suggested, detected, options, touched: UNTOUCHED, presetApplied: preset !== null };
}

export function createCarrierFile(source: FileSource, preset: ColumnMapping<CarrierField> | null): CarrierFile {
  const suggested = suggestMapping(source.table, CARRIER_FIELDS).mapping;
  const mapping = preset ?? suggested;
  const detected = detectCarrierOptions(source.table, mapping);
  const options: CarrierParseOptions = refreshed(
    { decimalSeparator: detected.decimalSeparator, dateOrder: detected.dateOrder, defaultCurrency: FALLBACK_CURRENCY, defaultCarrierName: '' },
    UNTOUCHED,
    detected,
  );
  return { source, mapping, suggested, detected, options, touched: UNTOUCHED, presetApplied: preset !== null };
}

export function withOrdersMapping(file: OrdersFile, mapping: ColumnMapping<OrderField>): OrdersFile {
  const detected = detectOrdersOptions(file.source.table, mapping);
  return { ...file, mapping, detected, options: refreshed(file.options, file.touched, detected) };
}

export function withCarrierMapping(file: CarrierFile, mapping: ColumnMapping<CarrierField>): CarrierFile {
  const detected = detectCarrierOptions(file.source.table, mapping);
  return { ...file, mapping, detected, options: refreshed(file.options, file.touched, detected) };
}

export function withOptions<F extends string, O extends OrdersParseOptions>(file: LoadedFile<F, O>, patch: Partial<O>): LoadedFile<F, O> {
  const touched = { ...file.touched };
  if (patch.decimalSeparator !== undefined) touched.decimalSeparator = true;
  if (patch.dateOrder !== undefined) touched.dateOrder = true;
  if (patch.defaultCurrency !== undefined) touched.defaultCurrency = true;
  return { ...file, options: { ...file.options, ...patch }, touched };
}

export const toOrdersImport = (file: OrdersFile): OrdersImport => ({ table: file.source.table, mapping: file.mapping, options: file.options });
export const toCarrierImport = (file: CarrierFile): CarrierImport => ({ table: file.source.table, mapping: file.mapping, options: file.options });

/** Currencies present in a file (currency column and default currency), for the VAT-rate settings. */
export function fileCurrencies(file: { source: FileSource; mapping: { currency?: number }; options: { defaultCurrency: string } }): string[] {
  const found = new Set<string>();
  const column = file.mapping.currency;
  let usesDefault = column === undefined;
  if (column !== undefined) {
    for (const value of columnValues(file.source.table, column, Number.MAX_SAFE_INTEGER)) {
      const parsed = normalizeCurrency(value);
      if (parsed.kind === 'ok') found.add(parsed.code);
    }
    if (file.source.table.rows.some((row) => (row[column] ?? '').trim() === '')) usesDefault = true;
  }
  if (usesDefault && /^[A-Z]{3}$/.test(file.options.defaultCurrency)) found.add(file.options.defaultCurrency);
  return [...found].sort();
}

/** The single currency a file states by itself (detected or typed by the user), if any. */
function ownSingleCurrency(file: LoadedFile<string, OrdersParseOptions>): string | null {
  if (!file.touched.defaultCurrency && file.detected.currency === null) return null;
  const currencies = fileCurrencies(file);
  return currencies.length === 1 ? (currencies[0] ?? null) : null;
}

/**
 * Currency taken from the other file by a file that gives none of its own (no currency column,
 * no code in its amounts or headers, nothing typed): the other file's currency when it states
 * exactly one. A carrier invoice in "$9.12" then follows a USD orders file, not the fallback.
 */
export function borrowedCurrency(
  file: LoadedFile<string, OrdersParseOptions>,
  other: LoadedFile<string, OrdersParseOptions> | null,
): string | null {
  if (file.touched.defaultCurrency || file.detected.currency !== null || other === null) return null;
  return ownSingleCurrency(other);
}

/** Where the default currency of a file comes from, to label it at import. */
export type CurrencyOrigin = 'user' | 'file' | 'otherFile' | 'fallback';

export function currencyOrigin(
  file: LoadedFile<string, OrdersParseOptions>,
  other: LoadedFile<string, OrdersParseOptions> | null,
): CurrencyOrigin {
  if (file.touched.defaultCurrency) return 'user';
  if (file.detected.currency !== null) return 'file';
  return borrowedCurrency(file, other) === null ? 'fallback' : 'otherFile';
}

/** Applies {@link borrowedCurrency}, or the fallback once the other file no longer gives one. */
export function withCurrencyFallback<F extends string, O extends OrdersParseOptions>(
  file: LoadedFile<F, O>,
  other: LoadedFile<string, OrdersParseOptions> | null,
): LoadedFile<F, O> {
  if (file.touched.defaultCurrency || file.detected.currency !== null) return file;
  const currency = borrowedCurrency(file, other) ?? FALLBACK_CURRENCY;
  return currency === file.options.defaultCurrency ? file : { ...file, options: { ...file.options, defaultCurrency: currency } };
}
