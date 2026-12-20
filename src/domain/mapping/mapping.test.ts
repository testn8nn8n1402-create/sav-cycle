import { describe, expect, it } from 'vitest';
import { parseCsvText, type RawTable } from '../csv/parse';
import { CARRIER_FIELDS, ORDER_FIELDS, carrierHasMatchKey, duplicateColumnAssignments, missingRequiredOrderFields } from './fields';
import { detectTaxBasisHint, headerSignature, isLikelyPersonalDataColumn, normalizeHeader } from './headers';
import { suggestMapping } from './suggest';

function table(csv: string): RawTable {
  const result = parseCsvText(csv);
  if (!result.ok) throw new Error(result.error);
  return result.table;
}

function mappedHeaders<F extends string>(t: RawTable, mapping: Partial<Record<F, number>>): Partial<Record<F, string>> {
  const out: Partial<Record<F, string>> = {};
  for (const [field, column] of Object.entries(mapping) as Array<[F, number]>) out[field] = t.headers[column];
  return out;
}

describe('normalizeHeader', () => {
  it('removes accents, punctuation and case', () => {
    expect(normalizeHeader('N° de suivi')).toBe('n de suivi');
    expect(normalizeHeader('total_shipping_tax_incl')).toBe('total shipping tax incl');
    expect(normalizeHeader('  Référence   expéditeur ')).toBe('reference expediteur');
  });
});

describe('isLikelyPersonalDataColumn', () => {
  it.each([
    'Email', 'Billing Name', 'Shipping Name', 'Shipping Street', 'Shipping Zip', 'Phone', 'Nom', 'Prénom',
    'Adresse de livraison', 'Notes', 'Customer', 'Client',
  ])('flags %s', (header) => {
    expect(isLikelyPersonalDataColumn(header)).toBe(true);
  });
  it.each([
    'Name', 'Shipping', 'Shipping Method', 'Lineitem name', 'Nom du transporteur', 'Référence client',
    'Customer reference', 'Montant HT', 'Tax 1 Name',
  ])('does not flag %s', (header) => {
    expect(isLikelyPersonalDataColumn(header)).toBe(false);
  });
});

describe('detectTaxBasisHint', () => {
  it.each([
    ['Montant HT', 'net'],
    ['Net amount', 'net'],
    ['Amount excl. VAT', 'net'],
    ['total_shipping_tax_excl', 'net'],
    ['Montant TTC', 'gross'],
    ['total_shipping_tax_incl', 'gross'],
    ['Bruttobetrag', null],
    ['Betrag brutto', 'gross'],
    ['Shipping', null],
  ] as const)('%s → %s', (header, hint) => {
    expect(detectTaxBasisHint(header)).toBe(hint);
  });
});

describe('suggestMapping — orders', () => {
  it('maps a Shopify orders export and ignores personal data columns', () => {
    const t = table(
      [
        'Name,Email,Financial Status,Paid at,Currency,Subtotal,Shipping,Taxes,Total,Shipping Method,Created at,Lineitem name,Shipping Name,Shipping Street,Cancelled at,Id',
        '#1001,a@example.invalid,paid,2026-09-01 10:00:00 +0200,CHF,45.00,7.90,3.96,52.90,Standard,2026-09-01 10:00:00 +0200,Mug,Client 1,Rue 1,,5001',
        '#1001,a@example.invalid,,,CHF,,,,,,2026-09-01 10:00:00 +0200,Plate,,,,5001',
      ].join('\n'),
    );
    const { mapping } = suggestMapping(t, ORDER_FIELDS);
    expect(mappedHeaders(t, mapping)).toEqual({
      orderRef: 'Name',
      orderDate: 'Created at',
      shippingCharged: 'Shipping',
      subtotal: 'Subtotal',
      currency: 'Currency',
      cancelled: 'Cancelled at',
    });
  });

  it('maps a WooCommerce-style export with semicolons and comma decimals', () => {
    const t = table(
      [
        'Order Number;Order Date;Order Status;Order Currency;Cart Subtotal;Shipping Total;Shipping Tax Total;Tracking Number;Billing First Name',
        '1234;15/09/2026;completed;EUR;42,00;6,90;1,15;LP123456789FR;Ana',
      ].join('\n'),
    );
    const { mapping } = suggestMapping(t, ORDER_FIELDS);
    expect(mappedHeaders(t, mapping)).toMatchObject({
      orderRef: 'Order Number',
      orderDate: 'Order Date',
      shippingCharged: 'Shipping Total',
      shippingTax: 'Shipping Tax Total',
      currency: 'Order Currency',
      trackingNumbers: 'Tracking Number',
    });
  });

  it('maps a PrestaShop-style export', () => {
    const t = table(
      [
        'id_order,reference,date_add,total_products_wt,total_shipping_tax_incl,total_shipping_tax_excl,shipping_number,iso_code',
        '12,XKBKNABJK,2026-09-15 10:00:00,59.90,8.00,7.40,6A12345678901,EUR',
      ].join('\n'),
    );
    const { mapping } = suggestMapping(t, ORDER_FIELDS);
    expect(mappedHeaders(t, mapping)).toMatchObject({
      orderRef: 'reference',
      orderDate: 'date_add',
      shippingCharged: 'total_shipping_tax_incl',
      subtotal: 'total_products_wt',
      trackingNumbers: 'shipping_number',
      currency: 'iso_code',
    });
  });

  it('does not map a text column to an amount field', () => {
    const t = table(['Order,Shipping cost', '1001,offerte', '1002,offerte', '1003,7.90'].join('\n'));
    const { mapping } = suggestMapping(t, ORDER_FIELDS);
    expect(mapping.shippingCharged).toBeUndefined();
  });
});

describe('suggestMapping — carrier', () => {
  it('maps a French carrier invoice', () => {
    const t = table(
      [
        "N° facture;N° ligne;Date d'expédition;Transporteur;N° de suivi;Référence expéditeur;Prestation;Libellé;Poids (kg);Montant HT;TVA;Devise",
        'F-1;1;02.09.2026;PostAlpine;PA000000001CH;#1001;Colis Eco;Tarif de base;1,2;8,20;0,66;CHF',
      ].join('\n'),
    );
    const { mapping } = suggestMapping(t, CARRIER_FIELDS);
    expect(mappedHeaders(t, mapping)).toEqual({
      invoiceNumber: 'N° facture',
      lineId: 'N° ligne',
      date: "Date d'expédition",
      carrier: 'Transporteur',
      trackingNumber: 'N° de suivi',
      orderRef: 'Référence expéditeur',
      chargeLabel: 'Libellé',
      amount: 'Montant HT',
      vatAmount: 'TVA',
      currency: 'Devise',
    });
  });

  it('maps a Colissimo-style invoice whose label column is "Prestation"', () => {
    const t = table(
      ['N° de colis;Référence client;Date de dépôt;Prestation;Montant HT (€)', '6A12345678901;XKBKNABJK;02/09/2026;Colissimo Domicile sans signature;6,95'].join('\n'),
    );
    expect(mappedHeaders(t, suggestMapping(t, CARRIER_FIELDS).mapping)).toEqual({
      trackingNumber: 'N° de colis',
      orderRef: 'Référence client',
      date: 'Date de dépôt',
      chargeLabel: 'Prestation',
      amount: 'Montant HT (€)',
    });
  });

  it('maps a FedEx-style invoice with "$" amounts', () => {
    const t = table(
      [
        'Invoice Number,Invoice Date,Express or Ground Tracking ID,Original Customer Reference,Service Type,Charge Description,Net Charge Amount',
        '884512345,09/14/2026,770123456789,#1001,Ground Residential,Transportation Charge,$9.12',
        '884512345,09/14/2026,770123456789,#1001,Ground Residential,Fuel Surcharge,"$1,012.40"',
      ].join('\n'),
    );
    expect(mappedHeaders(t, suggestMapping(t, CARRIER_FIELDS).mapping)).toEqual({
      invoiceNumber: 'Invoice Number',
      date: 'Invoice Date',
      trackingNumber: 'Express or Ground Tracking ID',
      orderRef: 'Original Customer Reference',
      chargeLabel: 'Charge Description',
      amount: 'Net Charge Amount',
    });
  });

  it('maps an English carrier invoice', () => {
    const t = table(
      [
        'Invoice Number,Shipment Date,Tracking Number,Customer Reference,Charge Description,Net Amount,VAT Amount,Currency',
        'INV-9,2026-09-02,1Z999AA10123456784,1001,Fuel surcharge,0.85,0.07,GBP',
      ].join('\n'),
    );
    const { mapping } = suggestMapping(t, CARRIER_FIELDS);
    expect(mappedHeaders(t, mapping)).toEqual({
      invoiceNumber: 'Invoice Number',
      date: 'Shipment Date',
      trackingNumber: 'Tracking Number',
      orderRef: 'Customer Reference',
      chargeLabel: 'Charge Description',
      amount: 'Net Amount',
      vatAmount: 'VAT Amount',
      currency: 'Currency',
    });
  });
});

describe('mapping validation helpers', () => {
  it('lists missing required fields', () => {
    expect(missingRequiredOrderFields({ orderRef: 0 })).toEqual(['shippingCharged']);
  });
  it('requires a match key on the carrier side', () => {
    expect(carrierHasMatchKey({ amount: 1 })).toBe(false);
    expect(carrierHasMatchKey({ amount: 1, orderRef: 0 })).toBe(true);
  });
  it('finds columns used twice', () => {
    expect(duplicateColumnAssignments({ orderRef: 0, trackingNumbers: 0, orderDate: 2 })).toEqual([0]);
  });
  it('computes a stable header signature', () => {
    expect(headerSignature(['A', 'B'])).toBe(headerSignature(['a', 'b ']));
    expect(headerSignature(['A', 'B'])).not.toBe(headerSignature(['B', 'A']));
  });
});
