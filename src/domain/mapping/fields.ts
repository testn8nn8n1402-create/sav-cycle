/**
 * Fields ParcelMargin can read from each file. None of them is personal data:
 * customer names, addresses, phone numbers and e-mails are never required.
 */

export type OrderField =
  | 'orderRef'
  | 'trackingNumbers'
  | 'orderDate'
  | 'shippingCharged'
  | 'shippingTax'
  | 'subtotal'
  | 'currency'
  | 'cancelled';

export type CarrierField =
  | 'lineId'
  | 'invoiceNumber'
  | 'trackingNumber'
  | 'orderRef'
  | 'date'
  | 'amount'
  | 'vatAmount'
  | 'currency'
  | 'carrier'
  | 'chargeLabel';

export type FieldKind = 'reference' | 'tracking' | 'identifier' | 'date' | 'amount' | 'currency' | 'text' | 'flag';

export interface FieldDefinition<F extends string> {
  id: F;
  kind: FieldKind;
  required: boolean;
  /** Normalized header names (see normalizeHeader) that identify the column. */
  synonyms: readonly string[];
  /** Header words that disqualify a column for this field (e.g. "shipping name" is not a shipping amount). */
  excludeWords?: readonly string[];
}

/** Column index chosen for each field; undefined = not mapped. */
export type ColumnMapping<F extends string> = Partial<Record<F, number>>;

export const ORDER_FIELDS: readonly FieldDefinition<OrderField>[] = [
  {
    id: 'orderRef',
    kind: 'reference',
    required: true,
    synonyms: [
      'name', 'order', 'order name', 'order number', 'order no', 'order nr', 'order id', 'order reference',
      'numero de commande', 'n commande', 'no commande', 'num commande', 'commande', 'reference commande',
      'ref commande', 'reference', 'id commande', 'id order', 'bestellnummer', 'bestellung', 'auftragsnummer',
    ],
    excludeWords: ['billing', 'shipping', 'customer', 'client', 'kunde', 'product', 'produit', 'lineitem', 'item'],
  },
  {
    id: 'trackingNumbers',
    kind: 'tracking',
    required: false,
    synonyms: [
      'tracking', 'tracking number', 'tracking numbers', 'tracking code', 'tracking id', 'fulfillment tracking',
      'numero de suivi', 'numeros de suivi', 'n de suivi', 'suivi', 'code de suivi', 'shipping number',
      'sendungsnummer', 'sendungsverfolgung', 'tracking nummer', 'awb',
    ],
    excludeWords: ['url', 'link', 'lien', 'company', 'transporteur', 'carrier'],
  },
  {
    id: 'orderDate',
    kind: 'date',
    required: false,
    synonyms: [
      'created at', 'date', 'order date', 'date de commande', 'date commande', 'date add', 'date created',
      'creation date', 'paid at', 'bestelldatum', 'datum', 'created',
    ],
    excludeWords: ['cancel', 'annul', 'fulfilled', 'expedition', 'due', 'birth', 'naissance', 'updated', 'modified'],
  },
  {
    id: 'shippingCharged',
    kind: 'amount',
    required: true,
    synonyms: [
      'shipping', 'shipping total', 'shipping amount', 'shipping price', 'shipping cost', 'shipping charged',
      'order shipping', 'total shipping', 'total shipping tax incl', 'total shipping tax excl', 'shipping tax incl',
      'frais de port', 'frais de livraison', 'livraison', 'frais d expedition', 'port', 'total livraison',
      'versandkosten', 'versand', 'lieferkosten', 'porto',
    ],
    excludeWords: [
      'name', 'street', 'address', 'address1', 'address2', 'city', 'zip', 'province', 'country', 'phone',
      'company', 'method', 'mode', 'tax', 'taxe', 'tva', 'vat', 'mwst', 'refund', 'rembourse', 'discount',
      'remise', 'carrier', 'transporteur', 'date', 'status', 'statut', 'number', 'tracking',
    ],
  },
  {
    id: 'shippingTax',
    kind: 'amount',
    required: false,
    synonyms: [
      'shipping tax', 'shipping tax total', 'order shipping tax', 'shipping vat', 'tva livraison', 'taxe livraison',
      'tva frais de port', 'mwst versand',
    ],
    excludeWords: ['rate', 'taux', 'name', 'incl', 'excl'],
  },
  {
    id: 'subtotal',
    kind: 'amount',
    required: false,
    synonyms: [
      'subtotal', 'sub total', 'order subtotal', 'sous total', 'total produits', 'total products',
      'total products wt', 'montant produits', 'items total', 'cart total', 'zwischensumme', 'warenwert',
    ],
    excludeWords: ['tax', 'taxe', 'shipping', 'livraison'],
  },
  {
    id: 'currency',
    kind: 'currency',
    required: false,
    synonyms: ['currency', 'devise', 'monnaie', 'currency code', 'waehrung', 'wahrung', 'iso code'],
  },
  {
    id: 'cancelled',
    kind: 'flag',
    required: false,
    synonyms: ['cancelled at', 'canceled at', 'cancelled', 'canceled', 'annulee', 'annule', 'date annulation', 'storniert'],
  },
];

export const CARRIER_FIELDS: readonly FieldDefinition<CarrierField>[] = [
  {
    id: 'lineId',
    kind: 'identifier',
    required: false,
    synonyms: [
      'line id', 'line', 'line number', 'line no', 'invoice line', 'invoice line id', 'ligne', 'n ligne', 'no ligne',
      'numero de ligne', 'id ligne', 'ligne facture', 'position', 'positionsnummer', 'pos', 'charge id', 'item id',
    ],
  },
  {
    id: 'invoiceNumber',
    kind: 'identifier',
    required: false,
    synonyms: [
      'invoice', 'invoice number', 'invoice no', 'invoice nr', 'invoice id', 'facture', 'numero de facture',
      'n facture', 'no facture', 'rechnung', 'rechnungsnummer', 'rechnungsnr',
    ],
    excludeWords: ['date', 'line', 'ligne', 'datum'],
  },
  {
    id: 'trackingNumber',
    kind: 'tracking',
    required: false,
    synonyms: [
      'tracking', 'tracking number', 'tracking no', 'tracking id', 'tracking code', 'numero de suivi', 'n de suivi',
      'suivi', 'numero colis', 'n colis', 'colis', 'parcel number', 'parcel id', 'shipment number', 'shipment id',
      'awb', 'waybill', 'lettre de voiture', 'barcode', 'code barre', 'sendungsnummer', 'paketnummer',
      'sendungs nr', 'identcode',
    ],
    excludeWords: ['url', 'link', 'lien', 'date', 'poids', 'weight'],
  },
  {
    id: 'orderRef',
    kind: 'reference',
    required: false,
    synonyms: [
      'reference', 'ref', 'shipper reference', 'customer reference', 'reference client', 'reference expediteur',
      'ref expediteur', 'reference commande', 'order reference', 'order ref', 'order number', 'order', 'commande',
      'n commande', 'referenz', 'kundenreferenz', 'auftragsnummer', 'bestellnummer', 'reference 1', 'ref 1',
    ],
    excludeWords: ['invoice', 'facture', 'tracking', 'suivi', 'colis', 'rechnung'],
  },
  {
    id: 'date',
    kind: 'date',
    required: false,
    synonyms: [
      'date', 'shipment date', 'ship date', 'shipping date', 'date d expedition', 'date expedition', 'date envoi',
      'date d envoi', 'pickup date', 'date de prise en charge', 'invoice date', 'date facture', 'date de facture',
      'versanddatum', 'datum', 'rechnungsdatum',
    ],
    excludeWords: ['due', 'echeance', 'faellig'],
  },
  {
    id: 'amount',
    kind: 'amount',
    required: true,
    synonyms: [
      'amount', 'net amount', 'amount excl vat', 'amount ht', 'total', 'total ht', 'total net', 'net', 'charge',
      'charges', 'cost', 'montant', 'montant ht', 'montant net', 'montant hors taxes', 'montant ttc', 'total ttc',
      'gross amount', 'cout', 'prix', 'price', 'betrag', 'nettobetrag', 'bruttobetrag', 'betrag netto',
      'invoice amount', 'billed amount', 'montant facture', 'net charge', 'net charge amount', 'billed charge',
    ],
    excludeWords: ['tva', 'vat', 'mwst', 'tax', 'taxe', 'weight', 'poids', 'rate', 'taux', 'quantity', 'quantite'],
  },
  {
    id: 'vatAmount',
    kind: 'amount',
    required: false,
    synonyms: ['vat', 'vat amount', 'tva', 'montant tva', 'mwst', 'mwst betrag', 'mehrwertsteuer', 'tax', 'tax amount', 'taxe'],
    excludeWords: ['rate', 'taux', 'satz', 'incl', 'excl', 'ttc', 'number', 'numero', 'id'],
  },
  {
    id: 'currency',
    kind: 'currency',
    required: false,
    synonyms: ['currency', 'devise', 'monnaie', 'currency code', 'waehrung', 'wahrung'],
  },
  {
    id: 'carrier',
    kind: 'text',
    required: false,
    synonyms: ['carrier', 'transporteur', 'courier', 'carrier name', 'transportunternehmen', 'spediteur', 'versanddienstleister', 'paketdienst'],
  },
  {
    id: 'chargeLabel',
    kind: 'text',
    required: false,
    synonyms: [
      'description', 'charge description', 'charge type', 'charge', 'type', 'libelle', 'designation', 'nature',
      'type de frais', 'prestation', 'libelle prestation', 'prestation detail', 'detail', 'bezeichnung', 'leistung',
      'beschreibung', 'surcharge type',
    ],
    excludeWords: ['amount', 'montant', 'betrag', 'id', 'date'],
  },
];

/** Fields that must be mapped before an analysis can run. */
export function missingRequiredOrderFields(mapping: ColumnMapping<OrderField>): OrderField[] {
  return ORDER_FIELDS.filter((field) => field.required && mapping[field.id] === undefined).map((field) => field.id);
}

export function missingRequiredCarrierFields(mapping: ColumnMapping<CarrierField>): CarrierField[] {
  const missing = CARRIER_FIELDS.filter((field) => field.required && mapping[field.id] === undefined).map((field) => field.id);
  return missing;
}

/** The carrier file needs at least one key to link a line to an order. */
export function carrierHasMatchKey(mapping: ColumnMapping<CarrierField>): boolean {
  return mapping.trackingNumber !== undefined || mapping.orderRef !== undefined;
}

/** Columns mapped to more than one field (a column can serve only one purpose). */
export function duplicateColumnAssignments<F extends string>(mapping: ColumnMapping<F>): number[] {
  const counts = new Map<number, number>();
  for (const column of Object.values(mapping) as Array<number | undefined>) {
    if (column === undefined) continue;
    counts.set(column, (counts.get(column) ?? 0) + 1);
  }
  return [...counts].filter(([, count]) => count > 1).map(([column]) => column);
}
