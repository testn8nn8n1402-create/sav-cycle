import type { RawTable } from './csv/parse';
import { CARRIER_FIELDS, ORDER_FIELDS, type CarrierField, type ColumnMapping, type OrderField } from './mapping/fields';
import { suggestMapping } from './mapping/suggest';
import { detectParseOptions, type CarrierImport, type DetectedParseOptions, type OrdersImport } from './pipeline';

/** Currency assumed for rows without a currency when the file gives no hint at all. */
export const FALLBACK_CURRENCY = 'CHF';

/** Formats detected from the mapped columns of an orders file. */
export function detectOrdersOptions(table: RawTable, mapping: ColumnMapping<OrderField>): DetectedParseOptions {
  return detectParseOptions(
    table,
    [mapping.shippingCharged, mapping.shippingTax, mapping.subtotal],
    mapping.orderDate,
    mapping.currency,
    mapping.shippingCharged,
  );
}

/** Formats detected from the mapped columns of a carrier file. */
export function detectCarrierOptions(table: RawTable, mapping: ColumnMapping<CarrierField>): DetectedParseOptions {
  return detectParseOptions(table, [mapping.amount, mapping.vatAmount], mapping.date, mapping.currency, mapping.amount);
}

/** Import with the suggested mapping and the detected formats, as the wizard pre-fills them. */
export function autoOrdersImport(table: RawTable): { input: OrdersImport; detected: DetectedParseOptions } {
  const mapping = suggestMapping(table, ORDER_FIELDS).mapping;
  const detected = detectOrdersOptions(table, mapping);
  return {
    input: {
      table,
      mapping,
      options: {
        decimalSeparator: detected.decimalSeparator,
        dateOrder: detected.dateOrder,
        defaultCurrency: detected.currency ?? FALLBACK_CURRENCY,
      },
    },
    detected,
  };
}

export function autoCarrierImport(table: RawTable, defaultCarrierName = ''): { input: CarrierImport; detected: DetectedParseOptions } {
  const mapping = suggestMapping(table, CARRIER_FIELDS).mapping;
  const detected = detectCarrierOptions(table, mapping);
  return {
    input: {
      table,
      mapping,
      options: {
        decimalSeparator: detected.decimalSeparator,
        dateOrder: detected.dateOrder,
        defaultCurrency: detected.currency ?? FALLBACK_CURRENCY,
        defaultCarrierName,
      },
    },
    detected,
  };
}
