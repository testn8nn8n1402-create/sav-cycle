/**
 * Fictitious demo dataset, generated in the browser (nothing is downloaded):
 * - an orders export in the style of Shopify (comma, decimal point, one row per line item);
 * - a carrier invoice export in French (semicolon, decimal comma, dd.mm.yyyy dates) from three
 *   invented carriers: PostAlpine, Velocis Express and EuroColis.
 *
 * The generator is deterministic (fixed seed): the files are identical on every run. It also
 * returns the ground truth of every order (expected cost and status) and the list of deliberate
 * anomalies, so the tests check the engine end to end. Names, e-mails, carriers and prices are
 * invented; the e-mail domain is the reserved "example.invalid".
 */
import { formatMinorPlain, grossToNet } from '../money';
import { addDaysIso } from '../parsers/date';
import type { AnalysisSettings, IssueCode, OrderStatus } from '../types';

export const DEMO_FILE_NAMES = {
  orders: 'demo-commandes-shopify.csv',
  carrier: 'demo-factures-transporteurs.csv',
} as const;

/** Tax settings matching the demo files (customer prices incl. VAT, carrier amounts excl. VAT). */
export const DEMO_SETTINGS: AnalysisSettings = {
  multiRowMode: 'orderLevel',
  tax: {
    comparisonBasis: 'net',
    orders: { basis: 'gross', defaultRateBp: 810, rateOverrides: [{ currency: 'EUR', rateBp: 0 }] },
    carrier: { basis: 'net', defaultRateBp: 810, rateOverrides: [{ currency: 'EUR', rateBp: 0 }] },
  },
};

const SEED = 0x2026_0901;
const ORDER_COUNT = 180;
const FIRST_ORDER = 1001;
const PERIOD_START = '2026-09-01';
const PERIOD_DAYS = 91;
/** Last shipment date covered by the carrier invoices: later orders are not invoiced yet. */
export const DEMO_INVOICE_CUTOFF = '2026-11-26';
/** Summer time (+0200) ends on this date in Switzerland. */
const WINTER_TIME_FROM = '2026-10-25';
const PACKAGING_GRAMS = 300;

type Currency = 'CHF' | 'EUR';
type Method = 'pickup' | 'standard' | 'express' | 'international';
type CarrierId = 'postalpine' | 'velocis' | 'eurocolis';
type Tariff = ReadonlyArray<readonly [maxGrams: number, priceMinor: number]>;

interface CarrierModel {
  name: string;
  currency: Currency;
  vatBp: number;
  fuelBp: number;
  refWithHash: boolean;
  /** Whether the shop writes this carrier's tracking numbers back into the orders export. */
  trackingInOrders: boolean;
  service: string;
  baseLabel: string;
  invoicePrefix: string;
  tariff: Tariff;
}

const CARRIERS: Record<CarrierId, CarrierModel> = {
  postalpine: {
    name: 'PostAlpine', currency: 'CHF', vatBp: 810, fuelBp: 0, refWithHash: true, trackingInOrders: true,
    service: 'Colis Eco', baseLabel: 'Affranchissement colis', invoicePrefix: 'PA',
    tariff: [[2000, 700], [5000, 890], [10000, 1150], [30000, 1790]],
  },
  velocis: {
    name: 'Velocis Express', currency: 'CHF', vatBp: 810, fuelBp: 750, refWithHash: false, trackingInOrders: false,
    service: 'Express 24h', baseLabel: 'Transport express', invoicePrefix: 'VX',
    tariff: [[2000, 1240], [5000, 1380], [10000, 1690], [30000, 2450]],
  },
  eurocolis: {
    name: 'EuroColis', currency: 'EUR', vatBp: 0, fuelBp: 600, refWithHash: true, trackingInOrders: true,
    service: 'International Standard', baseLabel: 'Fret international', invoicePrefix: 'EC',
    tariff: [[2000, 1120], [5000, 1460], [10000, 1980], [30000, 3100]],
  },
};

/** PostAlpine parcels sent abroad (billed in CHF, VAT-exempt export). */
const POSTALPINE_INTERNATIONAL: Tariff = [[2000, 1690], [5000, 2190], [10000, 2990], [30000, 4490]];

/** Customer shipping prices, VAT included, and free-shipping thresholds on the subtotal. */
const CUSTOMER_FEE: Record<Method, number> = { pickup: 0, standard: 790, express: 1490, international: 1290 };
const FREE_SHIPPING_FROM: Partial<Record<Method, number>> = { standard: 8000, international: 12000 };
const METHOD_LABEL: Record<Method, string> = {
  pickup: 'Retrait en boutique',
  standard: 'Standard (2-3 jours)',
  express: 'Express 24h',
  international: 'International',
};

interface Product {
  sku: string;
  name: string;
  price: number;
  grams: number;
}

const PRODUCTS: readonly Product[] = [
  { sku: 'MUG-GRS', name: 'Tasse en grès émaillé', price: 2400, grams: 450 },
  { sku: 'CAR-A5', name: 'Carnet ligné A5', price: 1490, grams: 300 },
  { sku: 'BGI-CDR', name: 'Bougie parfumée cèdre', price: 3200, grams: 600 },
  { sku: 'PLD-LAI', name: 'Plaid en laine', price: 8900, grams: 1400 },
  { sku: 'LMP-BUR', name: 'Lampe de bureau', price: 11900, grams: 2600 },
  { sku: 'THE-VRT', name: 'Thé vert bio 100 g', price: 1250, grams: 150 },
  { sku: 'PLT-CER', name: 'Assiette en céramique', price: 2900, grams: 800 },
  { sku: 'COU-LIN', name: 'Coussin en lin', price: 4900, grams: 700 },
  { sku: 'JAR-HRB', name: "Kit jardin d'herbes", price: 3900, grams: 1900 },
  { sku: 'VAS-VER', name: 'Vase en verre soufflé', price: 6900, grams: 1600 },
  { sku: 'PLA-OLI', name: "Planche en bois d'olivier", price: 5400, grams: 1200 },
  { sku: 'SAV-ART', name: 'Savon artisanal', price: 890, grams: 120 },
];

const product = (sku: string): Product => {
  const found = PRODUCTS.find((p) => p.sku === sku);
  if (!found) throw new Error(`unknown demo product ${sku}`);
  return found;
};

/* ------------------------------------------------------------------------------------------------
 * Deliberate anomalies
 * ---------------------------------------------------------------------------------------------- */

export type DemoAnomalyId =
  | 'freeShipping'
  | 'multiParcel'
  | 'repeatedShipping'
  | 'conflictingShipping'
  | 'missingDate'
  | 'cancelledWithoutCost'
  | 'cancelledWithCost'
  | 'pickupOrders'
  | 'missingFromInvoices'
  | 'notInvoicedYet'
  | 'referenceTypo'
  | 'currencyMismatch'
  | 'possibleDuplicate'
  | 'duplicateLineId'
  | 'invalidAmount'
  | 'sharedTracking'
  | 'partiallyBilled'
  | 'duties'
  | 'credits'
  | 'negativeNetCost'
  | 'roundedAmount'
  | 'returns'
  | 'unknownReferences'
  | 'unknownTracking'
  | 'scientificNotation'
  | 'unmatchedCredit';

export interface DemoAnomaly {
  id: DemoAnomalyId;
  /** Orders concerned, as written in the orders file. */
  orders: string[];
  /** Issue codes the engine must attach to each of these orders. */
  orderCodes: IssueCode[];
  /** Carrier references or tracking numbers of lines concerned (as written in the carrier file). */
  lines: string[];
  /** Issue codes the engine must attach to these lines. */
  lineCodes: IssueCode[];
}

export interface DemoOrderTruth {
  ref: string;
  currency: Currency;
  /** Shipping paid by the customer, VAT included (as in the orders file). */
  chargedGross: number;
  /** Shipping paid by the customer on the comparison basis (net). */
  chargedNet: number;
  /** Sum of the shipping-cost lines billed for the order (net, duties excluded); null if none or unreadable. */
  cost: number | null;
  parcels: number;
  expectedStatus: OrderStatus;
}

export interface DemoDataset {
  orders: { fileName: string; text: string };
  carrier: { fileName: string; text: string };
  anomalies: DemoAnomaly[];
  truth: DemoOrderTruth[];
}

interface Forced {
  currency?: Currency;
  method?: Method;
  carrier?: CarrierId;
  items?: ReadonlyArray<readonly [sku: string, qty: number]>;
  parcels?: number;
}

/** Orders whose content is fixed so that each anomaly is unambiguous. */
const FORCED: Readonly<Record<number, Forced>> = {
  1015: { method: 'standard', currency: 'CHF', items: [['MUG-GRS', 1], ['CAR-A5', 1]] },
  1020: { method: 'standard', currency: 'CHF', items: [['PLD-LAI', 1], ['LMP-BUR', 1], ['VAS-VER', 1]], parcels: 2 },
  1029: { method: 'standard', currency: 'CHF', items: [['BGI-CDR', 1]] },
  1033: { method: 'standard', currency: 'CHF', items: [['COU-LIN', 1]] },
  1037: { method: 'standard', currency: 'CHF', items: [['PLT-CER', 2]] },
  1046: { method: 'international', currency: 'EUR', carrier: 'postalpine', items: [['VAS-VER', 1]] },
  1050: { method: 'standard', currency: 'CHF', items: [['MUG-GRS', 2]] },
  1051: { method: 'standard', currency: 'CHF', items: [['SAV-ART', 2]] },
  1058: { method: 'standard', currency: 'CHF', items: [['CAR-A5', 1]] },
  1063: { method: 'standard', currency: 'CHF', items: [['JAR-HRB', 1]] },
  1072: { method: 'standard', currency: 'CHF', items: [['THE-VRT', 2]] },
  1077: { method: 'express', currency: 'CHF', items: [['BGI-CDR', 1]] },
  1084: { method: 'standard', currency: 'CHF', items: [['PLA-OLI', 1]] },
  1088: { method: 'international', currency: 'EUR', items: [['PLD-LAI', 1], ['COU-LIN', 1]] },
  1089: { method: 'standard', currency: 'CHF', items: [['PLT-CER', 1]] },
  1094: { method: 'standard', currency: 'CHF', items: [['THE-VRT', 1], ['SAV-ART', 1]] },
  1099: { method: 'express', currency: 'CHF', items: [['LMP-BUR', 1]] },
  1103: { method: 'international', currency: 'EUR', carrier: 'postalpine', items: [['COU-LIN', 1]] },
  1111: { method: 'standard', currency: 'CHF', items: [['LMP-BUR', 1], ['JAR-HRB', 1]], parcels: 2 },
  1118: { method: 'standard', currency: 'CHF', items: [['VAS-VER', 1]] },
  1122: { method: 'standard', currency: 'CHF', items: [['MUG-GRS', 1]] },
  1126: { method: 'express', currency: 'CHF', items: [['PLA-OLI', 1]] },
  1131: { method: 'international', currency: 'EUR', items: [['LMP-BUR', 1]] },
  1133: { method: 'standard', currency: 'CHF', items: [['BGI-CDR', 1], ['THE-VRT', 1]] },
  1142: { method: 'standard', currency: 'CHF', items: [['COU-LIN', 1], ['SAV-ART', 1], ['CAR-A5', 1]] },
  1144: { method: 'standard', currency: 'CHF', items: [['PLD-LAI', 2], ['LMP-BUR', 1], ['VAS-VER', 1]], parcels: 3 },
  1150: { method: 'standard', currency: 'CHF', items: [['VAS-VER', 1]] },
  1157: { method: 'standard', currency: 'CHF', items: [['JAR-HRB', 1], ['PLA-OLI', 1]], parcels: 2 },
  1167: { method: 'international', currency: 'EUR', carrier: 'postalpine', items: [['PLT-CER', 1]] },
};

const ANOMALY = {
  repeated: [1015, 1142],
  conflicting: 1094,
  missingDate: 1058,
  cancelledBeforeShipping: 1037,
  cancelledAfterLabel: 1122,
  missingFromInvoices: 1029,
  referenceTypo: 1077,
  currencyMismatch: [1046, 1103, 1167],
  possibleDuplicate: 1063,
  duplicateLineId: 1118,
  invalidAmount: 1084,
  sharedTracking: [1050, 1051] as const,
  partiallyBilled: 1157,
  duties: [1088, 1131],
  creditRemote: 1072,
  creditAddress: 1133,
  negativeNet: 1150,
  roundedFuel: 1099,
  multiParcel: [1020, 1111, 1144],
  returns: [1033, 1089, 1126],
} as const;

/* ------------------------------------------------------------------------------------------------
 * Helpers
 * ---------------------------------------------------------------------------------------------- */

/** Small, fast, seedable PRNG (mulberry32). */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A fixed number of draws per order keeps every order independent of the others' overrides. */
function draws(rng: () => number, count: number): (index: number) => number {
  const values = Array.from({ length: count }, () => rng());
  return (index) => values[index] ?? 0;
}

const pick = <T,>(items: readonly T[], r: number): T => items[Math.min(items.length - 1, Math.floor(r * items.length))] as T;

function priceFor(tariff: Tariff, grams: number): number {
  for (const [maxGrams, price] of tariff) if (grams <= maxGrams) return price;
  return tariff[tariff.length - 1]?.[1] ?? 0;
}

/** Percentage of a positive amount, rounded half up, in integer arithmetic. */
const percentOf = (amount: number, bp: number): number => Math.floor((amount * bp + 5000) / 10000);

const minDate = (a: string, b: string): string => (a < b ? a : b);

function trackingNumber(carrier: CarrierId, sequence: number): string {
  switch (carrier) {
    case 'postalpine':
      return `PA${480_120_000 + sequence * 37}CH`;
    case 'velocis':
      return `VX${7_104_000_000 + sequence * 53}`;
    case 'eurocolis':
      return `EC${310_552_000_000 + sequence * 91}`;
  }
}

const dottedDate = (iso: string): string => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

function shopTimestamp(iso: string, secondsOfDay: number): string {
  const hh = String(Math.floor(secondsOfDay / 3600)).padStart(2, '0');
  const mm = String(Math.floor((secondsOfDay % 3600) / 60)).padStart(2, '0');
  const ss = String(secondsOfDay % 60).padStart(2, '0');
  return `${iso} ${hh}:${mm}:${ss} ${iso < WINTER_TIME_FROM ? '+0200' : '+0100'}`;
}

function csvLine(values: readonly string[], delimiter: ',' | ';'): string {
  return values
    .map((value) => (value.includes(delimiter) || /["\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value))
    .join(delimiter);
}

/* ------------------------------------------------------------------------------------------------
 * Generation
 * ---------------------------------------------------------------------------------------------- */

interface PlannedLine {
  carrier: CarrierId;
  date: string;
  tracking: string | null;
  ref: string | null;
  service: string;
  label: string;
  grams: number | null;
  /** Net amount in minor units; null for an unreadable amount. */
  amount: number | null;
  /** Text written instead of the formatted amount (unreadable or over-precise values). */
  amountText?: string;
  vatBp: number;
  orderNumber: number | null;
  countsAsCost: boolean;
  invoice?: string;
  lineNumber?: number;
}

interface PlannedOrder {
  number: number;
  date: string;
  seconds: number;
  currency: Currency;
  method: Method;
  items: Array<{ product: Product; qty: number }>;
  subtotal: number;
  fee: number;
  trackings: string[];
  shipDate: string;
  cancelled: boolean;
  fulfilled: boolean;
  zip: string;
  country: string;
}

const ORDER_HEADERS = [
  'Name', 'Email', 'Financial Status', 'Paid at', 'Fulfillment Status', 'Fulfilled at', 'Currency', 'Subtotal',
  'Shipping', 'Taxes', 'Total', 'Discount Amount', 'Shipping Method', 'Created at', 'Lineitem quantity',
  'Lineitem name', 'Lineitem price', 'Lineitem sku', 'Shipping Name', 'Shipping Zip', 'Shipping Country',
  'Cancelled at', 'Tracking Number',
] as const;

const CARRIER_HEADERS = [
  'N° facture', 'N° ligne', "Date d'expédition", 'Transporteur', 'N° de suivi', 'Référence expéditeur', 'Prestation',
  'Libellé', 'Poids (kg)', 'Montant HT', 'TVA', 'Devise',
] as const;

export function buildDemoDataset(): DemoDataset {
  const rng = mulberry32(SEED);
  const sequences: Record<CarrierId, number> = { postalpine: 0, velocis: 0, eurocolis: 0 };
  const nextTracking = (carrier: CarrierId) => trackingNumber(carrier, (sequences[carrier] += 1));
  const orders: PlannedOrder[] = [];
  const lines: PlannedLine[] = [];
  const truth: DemoOrderTruth[] = [];
  const pickupOrders: string[] = [];
  const lateOrders: string[] = [];
  const freeShippingOrders: string[] = [];
  const refOf = (n: number) => `#${n}`;
  const has = (list: readonly number[], n: number) => list.includes(n);

  for (let i = 0; i < ORDER_COUNT; i += 1) {
    const number = FIRST_ORDER + i;
    const r = draws(rng, 20);
    const forced = FORCED[number] ?? {};
    const isForced = FORCED[number] !== undefined;
    const date = addDaysIso(PERIOD_START, Math.floor((i * PERIOD_DAYS) / ORDER_COUNT));
    const currency: Currency = forced.currency ?? (r(0) < 0.15 ? 'EUR' : 'CHF');
    const method: Method =
      forced.method ?? (currency === 'EUR' ? 'international' : r(1) < 0.04 ? 'pickup' : r(1) < 0.19 ? 'express' : 'standard');
    const carrierId: CarrierId | null =
      forced.carrier ?? (method === 'pickup' ? null : method === 'express' ? 'velocis' : method === 'international' ? 'eurocolis' : 'postalpine');

    const itemCount = r(2) < 0.45 ? 1 : r(2) < 0.75 ? 2 : r(2) < 0.9 ? 3 : 4;
    const items = forced.items
      ? forced.items.map(([sku, qty]) => ({ product: product(sku), qty }))
      : mergeItems(Array.from({ length: itemCount }, (_, k) => ({ product: pick(PRODUCTS, r(3 + k)), qty: r(7 + k) < 0.15 ? 2 : 1 })));
    const subtotal = items.reduce((sum, item) => sum + item.product.price * item.qty, 0);
    const threshold = FREE_SHIPPING_FROM[method];
    const fee = threshold !== undefined && subtotal >= threshold ? 0 : CUSTOMER_FEE[method];
    if (fee === 0 && method !== 'pickup') freeShippingOrders.push(refOf(number));

    const delay = Math.floor(r(12) * 3);
    const shipDate = date <= DEMO_INVOICE_CUTOFF && addDaysIso(date, delay) > DEMO_INVOICE_CUTOFF ? date : addDaysIso(date, delay);
    const cancelled = number === ANOMALY.cancelledBeforeShipping || number === ANOMALY.cancelledAfterLabel;
    const shipped = method !== 'pickup' && !cancelled;
    const invoiced = carrierId !== null && date <= DEMO_INVOICE_CUTOFF && number !== ANOMALY.missingFromInvoices && number !== ANOMALY.cancelledBeforeShipping;
    if (method === 'pickup') pickupOrders.push(refOf(number));
    if (carrierId !== null && date > DEMO_INVOICE_CUTOFF) lateOrders.push(refOf(number));

    // Parcels.
    const units = items.flatMap((item) => Array.from({ length: item.qty }, () => item.product));
    const totalGrams = units.reduce((sum, unit) => sum + unit.grams, 0);
    const parcelCount = number === ANOMALY.sharedTracking[1] || carrierId === null || number === ANOMALY.cancelledBeforeShipping
      ? 0
      : (forced.parcels ?? (totalGrams > 9000 || units.length >= 5 ? 2 : 1));
    const parcelGrams = Array.from({ length: parcelCount }, (_, p) =>
      PACKAGING_GRAMS + units.filter((_, u) => u % parcelCount === p).reduce((sum, unit) => sum + unit.grams, 0),
    );
    const parcels = parcelGrams.map((grams) => ({ grams, tracking: carrierId ? nextTracking(carrierId) : '' }));

    // Orders-file tracking numbers.
    let trackings: string[] = [];
    if (carrierId && CARRIERS[carrierId].trackingInOrders && shipped) trackings = parcels.map((parcel) => parcel.tracking);
    if (number === ANOMALY.sharedTracking[1]) {
      // Shipped together with the previous order: the shop entered the same tracking number.
      trackings = [...(orders.find((o) => o.number === ANOMALY.sharedTracking[0])?.trackings ?? [])];
    }

    orders.push({
      number, date, seconds: 7 * 3600 + Math.floor(r(11) * 15 * 3600), currency, method, items, subtotal, fee, trackings,
      shipDate, cancelled, fulfilled: shipped || method === 'pickup', ...destination(currency, r(16)),
    });

    // Carrier lines.
    const orderLines: PlannedLine[] = [];
    if (carrierId && invoiced) {
      const model = CARRIERS[carrierId];
      const international = carrierId === 'postalpine' && currency === 'EUR';
      const tariff = international ? POSTALPINE_INTERNATIONAL : model.tariff;
      const vatBp = international ? 0 : model.vatBp;
      const service = international ? 'Colis International' : model.service;
      const reference = number === ANOMALY.referenceTypo ? String(number).replace('0', 'O') : model.refWithHash ? refOf(number) : String(number);
      const line = (parcel: { tracking: string; grams: number } | null, label: string, amount: number | null, extra: Partial<PlannedLine> = {}): PlannedLine => ({
        carrier: carrierId, date: shipDate, tracking: parcel?.tracking ?? null, ref: reference, service, label,
        grams: parcel?.grams ?? null, amount, vatBp, orderNumber: number, countsAsCost: true, ...extra,
      });
      const billedParcels = number === ANOMALY.partiallyBilled ? parcels.slice(0, 1) : parcels;

      billedParcels.forEach((parcel, p) => {
        const base = priceFor(tariff, parcel.grams);
        orderLines.push(
          number === ANOMALY.invalidAmount && p === 0
            ? line(parcel, model.baseLabel, null, { amountText: 'N/A' })
            : line(parcel, model.baseLabel, base),
        );
        if (model.fuelBp > 0 && !international) {
          const fuel = percentOf(base, model.fuelBp);
          const overPrecise = number === ANOMALY.roundedFuel ? formatThreeDecimals((base * model.fuelBp) / 10000) : undefined;
          orderLines.push(line(parcel, 'Surcharge carburant', fuel, overPrecise ? { amountText: overPrecise } : {}));
        }
        if (isForced) return;
        if (parcel.grams > 8000) orderLines.push(line(parcel, 'Supplément encombrant', 1800));
        if (p !== 0) return;
        // Occasional supplements on the first parcel of ordinary orders.
        if (carrierId === 'postalpine' && r(13) < 0.05) orderLines.push(line(parcel, 'Supplément zone éloignée', 580));
        if (carrierId === 'postalpine' && r(14) < 0.03) {
          orderLines.push(line(parcel, "Correction d'adresse", 900, { ref: null, date: minDate(addDaysIso(shipDate, 1), DEMO_INVOICE_CUTOFF) }));
        }
        if (carrierId === 'eurocolis' && r(13) < 0.05) orderLines.push(line(parcel, 'Supplément zone éloignée', 750));
        if (carrierId === 'velocis' && r(13) < 0.08) orderLines.push(line(parcel, 'Livraison samedi', 800, { ref: null }));
        if (carrierId === 'velocis' && shipDate >= '2026-11-16') orderLines.push(line(parcel, 'Supplément haute saison', 120));
        if (r(15) < 0.025 && addDaysIso(shipDate, 8) <= DEMO_INVOICE_CUTOFF) {
          orderLines.push(line(parcel, 'Retour expéditeur', base, { date: addDaysIso(shipDate, 8) }));
        }
      });

      const first = billedParcels[0];
      if (first) {
        const later = (days: number) => minDate(addDaysIso(shipDate, days), DEMO_INVOICE_CUTOFF);
        if (has(ANOMALY.returns, number)) orderLines.push(line(first, 'Retour expéditeur', priceFor(tariff, first.grams), { date: later(8) }));
        if (number === ANOMALY.creditRemote) {
          orderLines.push(line(first, 'Supplément zone éloignée', 580));
          orderLines.push(line(first, 'Avoir supplément zone éloignée', -580, { date: later(14) }));
        }
        if (number === ANOMALY.creditAddress) {
          orderLines.push(line(first, "Correction d'adresse", 900, { ref: null }));
          orderLines.push(line(first, "Avoir correction d'adresse", -900, { date: later(14) }));
        }
        if (number === ANOMALY.negativeNet) orderLines.push(line(first, 'Indemnisation colis endommagé', -6500, { date: later(7) }));
        if (has(ANOMALY.duties, number)) {
          orderLines.push(line(first, 'Droits de douane', 2340, { countsAsCost: false, vatBp: 0 }));
          orderLines.push(line(first, "TVA à l'importation", 1875, { countsAsCost: false, vatBp: 0 }));
        }
        if (number === ANOMALY.possibleDuplicate) orderLines.push(line(first, model.baseLabel, priceFor(tariff, first.grams)));
      }
    }
    lines.push(...orderLines);

    // Ground truth.
    const rate = currency === 'EUR' ? 0 : 810;
    const costLines = orderLines.filter((l) => l.countsAsCost);
    const unreadable = costLines.some((l) => l.amount === null);
    truth.push({
      ref: refOf(number),
      currency,
      chargedGross: fee,
      chargedNet: grossToNet(fee, rate),
      cost: costLines.length === 0 || unreadable ? null : costLines.reduce((sum, l) => sum + (l.amount ?? 0), 0),
      parcels: parcels.length,
      expectedStatus: expectedStatus(number, method, carrierId, date),
    });
  }

  lines.push(...unknownLines(nextTracking));
  numberInvoiceLines(lines);
  // The same invoice line exported twice (two exports pasted together).
  const copied = lines.find((l) => l.orderNumber === ANOMALY.duplicateLineId && l.label === CARRIERS.postalpine.baseLabel);
  if (copied) lines.push({ ...copied });

  return {
    orders: { fileName: DEMO_FILE_NAMES.orders, text: ordersCsv(orders) },
    carrier: { fileName: DEMO_FILE_NAMES.carrier, text: carrierCsv(lines) },
    anomalies: anomalies({ pickupOrders, lateOrders, freeShippingOrders }),
    truth,
  };
}

/** Invented postcodes at city level (no street, no person). */
function destination(currency: Currency, r: number): { zip: string; country: string } {
  const places: ReadonlyArray<readonly [string, string]> =
    currency === 'CHF'
      ? [['1003', 'CH'], ['1205', 'CH'], ['2000', 'CH'], ['3011', 'CH'], ['6900', 'CH'], ['8001', 'CH']]
      : [['75011', 'FR'], ['69002', 'FR'], ['10117', 'DE'], ['20121', 'IT'], ['1010', 'AT']];
  const [zip, country] = pick(places, r);
  return { zip, country };
}

function mergeItems(items: Array<{ product: Product; qty: number }>): Array<{ product: Product; qty: number }> {
  const merged: Array<{ product: Product; qty: number }> = [];
  for (const item of items) {
    const existing = merged.find((m) => m.product.sku === item.product.sku);
    if (existing) existing.qty += item.qty;
    else merged.push({ ...item });
  }
  return merged;
}

/** 103.5 → "1,035": a value written with too many decimals by a spreadsheet formula. */
function formatThreeDecimals(minorWithFraction: number): string {
  const thousandths = Math.round(minorWithFraction * 10);
  const units = Math.floor(thousandths / 1000);
  return `${units},${String(thousandths % 1000).padStart(3, '0')}`;
}

function expectedStatus(number: number, method: Method, carrierId: CarrierId | null, date: string): OrderStatus {
  if (number === ANOMALY.cancelledBeforeShipping) return 'excluded';
  const review: readonly number[] = [
    ANOMALY.conflicting, ANOMALY.cancelledAfterLabel, ...ANOMALY.currencyMismatch, ANOMALY.possibleDuplicate,
    ANOMALY.duplicateLineId, ANOMALY.invalidAmount, ...ANOMALY.sharedTracking, ANOMALY.partiallyBilled, ANOMALY.negativeNet,
  ];
  if (review.includes(number)) return 'review';
  if (method === 'pickup' || carrierId === null || date > DEMO_INVOICE_CUTOFF) return 'unmatched';
  if (number === ANOMALY.missingFromInvoices || number === ANOMALY.referenceTypo) return 'unmatched';
  return 'confirmed';
}

function unknownLines(nextTracking: (carrier: CarrierId) => string): PlannedLine[] {
  const pa = CARRIERS.postalpine;
  const base = { carrier: 'postalpine' as const, service: pa.service, vatBp: pa.vatBp, orderNumber: null, countsAsCost: true };
  return [
    // Orders placed before the period of the orders export.
    { ...base, date: '2026-08-28', tracking: nextTracking('postalpine'), ref: '#0987', label: pa.baseLabel, grams: 2400, amount: 890 },
    { ...base, date: '2026-08-31', tracking: nextTracking('postalpine'), ref: '#0995', label: pa.baseLabel, grams: 1100, amount: 700 },
    // A supplement on a parcel that appears nowhere else.
    { ...base, date: '2026-10-14', tracking: 'PA999999999CH', ref: null, label: "Correction d'adresse", grams: null, amount: 900 },
    // A credit for an order outside the export.
    { ...base, date: '2026-09-10', tracking: null, ref: '#0991', label: 'Avoir supplément zone éloignée', grams: null, amount: -450 },
    // A tracking number turned into scientific notation by a spreadsheet, without reference.
    {
      carrier: 'velocis', service: CARRIERS.velocis.service, vatBp: CARRIERS.velocis.vatBp, orderNumber: null, countsAsCost: true,
      date: '2026-10-09', tracking: '9,87654E+11', ref: null, label: CARRIERS.velocis.baseLabel, grams: 1500, amount: 1240,
    },
  ];
}

/** One invoice per carrier and month; lines numbered by date within each invoice. */
function numberInvoiceLines(lines: PlannedLine[]): void {
  const order = lines.map((line, index) => ({ line, index }));
  const rank: Record<CarrierId, number> = { postalpine: 0, velocis: 1, eurocolis: 2 };
  order.sort((a, b) => rank[a.line.carrier] - rank[b.line.carrier] || a.line.date.localeCompare(b.line.date) || a.index - b.index);
  const counters = new Map<string, number>();
  for (const { line } of order) {
    const model = CARRIERS[line.carrier];
    // Late-August shipments are billed on the September invoice.
    const month = line.date < PERIOD_START ? PERIOD_START.slice(0, 7) : line.date.slice(0, 7);
    const invoice = `${model.invoicePrefix}-${month.replace('-', '')}`;
    const next = (counters.get(invoice) ?? 0) + 1;
    counters.set(invoice, next);
    line.invoice = invoice;
    line.lineNumber = next;
  }
  lines.splice(0, lines.length, ...order.map(({ line }) => line));
}

function ordersCsv(orders: readonly PlannedOrder[]): string {
  const rows: string[] = [csvLine(ORDER_HEADERS, ',')];
  for (const o of orders) {
    const number = o.number;
    const vat = o.currency === 'CHF' ? Math.round(((o.subtotal + o.fee) * 810) / 10810) : 0;
    const created = number === ANOMALY.missingDate ? '' : shopTimestamp(o.date, o.seconds);
    const money = (minor: number) => formatMinorPlain(minor, '.');
    o.items.forEach((item, index) => {
      const first = index === 0;
      const repeat = first || (ANOMALY.repeated as readonly number[]).includes(number) || (number === ANOMALY.conflicting && index === 1);
      const shipping = number === ANOMALY.conflicting && index === 1 ? 990 : o.fee;
      const record: Record<(typeof ORDER_HEADERS)[number], string> = {
        Name: `#${number}`,
        Email: `client${number}@example.invalid`,
        'Financial Status': first ? (o.cancelled ? 'refunded' : 'paid') : '',
        'Paid at': first ? shopTimestamp(o.date, o.seconds + 40) : '',
        'Fulfillment Status': first ? (o.fulfilled ? 'fulfilled' : 'unfulfilled') : '',
        'Fulfilled at': first && o.fulfilled ? shopTimestamp(o.method === 'pickup' ? o.date : o.shipDate, 15 * 3600) : '',
        Currency: first ? o.currency : '',
        Subtotal: repeat ? money(o.subtotal) : '',
        Shipping: repeat ? money(shipping) : '',
        Taxes: first ? money(vat) : '',
        Total: first ? money(o.subtotal + o.fee) : '',
        'Discount Amount': first ? '0.00' : '',
        'Shipping Method': first ? METHOD_LABEL[o.method] : '',
        'Created at': created,
        'Lineitem quantity': String(item.qty),
        'Lineitem name': item.product.name,
        'Lineitem price': money(item.product.price),
        'Lineitem sku': item.product.sku,
        'Shipping Name': first ? `Client démo ${number}` : '',
        'Shipping Zip': first ? o.zip : '',
        'Shipping Country': first ? o.country : '',
        'Cancelled at': first && o.cancelled ? shopTimestamp(addDaysIso(o.date, 1), 9 * 3600) : '',
        'Tracking Number': first ? o.trackings.join(', ') : '',
      };
      rows.push(csvLine(ORDER_HEADERS.map((header) => record[header]), ','));
    });
  }
  return `${rows.join('\r\n')}\r\n`;
}

function carrierCsv(lines: readonly PlannedLine[]): string {
  const rows: string[] = [csvLine(CARRIER_HEADERS, ';')];
  for (const line of lines) {
    const model = CARRIERS[line.carrier];
    const vat = line.amount === null ? '' : formatMinorPlain(Math.sign(line.amount) * percentOf(Math.abs(line.amount), line.vatBp), ',');
    rows.push(
      csvLine(
        [
          line.invoice ?? '',
          String(line.lineNumber ?? ''),
          dottedDate(line.date),
          model.name,
          line.tracking ?? '',
          line.ref ?? '',
          line.service,
          line.label,
          line.grams === null ? '' : (line.grams / 1000).toFixed(2).replace('.', ','),
          line.amountText ?? (line.amount === null ? '' : formatMinorPlain(line.amount, ',')),
          vat,
          model.currency,
        ],
        ';',
      ),
    );
  }
  return `${rows.join('\r\n')}\r\n`;
}

function anomalies(found: { pickupOrders: string[]; lateOrders: string[]; freeShippingOrders: string[] }): DemoAnomaly[] {
  const refs = (...numbers: readonly number[]) => numbers.map((n) => `#${n}`);
  return [
    { id: 'freeShipping', orders: found.freeShippingOrders, orderCodes: [], lines: [], lineCodes: [] },
    { id: 'multiParcel', orders: refs(...ANOMALY.multiParcel), orderCodes: [], lines: [], lineCodes: [] },
    { id: 'repeatedShipping', orders: refs(...ANOMALY.repeated), orderCodes: ['REPEATED_ORDER_VALUE'], lines: [], lineCodes: [] },
    { id: 'conflictingShipping', orders: refs(ANOMALY.conflicting), orderCodes: ['CONFLICTING_ORDER_VALUES'], lines: [], lineCodes: [] },
    { id: 'missingDate', orders: refs(ANOMALY.missingDate), orderCodes: ['MISSING_DATE'], lines: [], lineCodes: [] },
    { id: 'cancelledWithoutCost', orders: refs(ANOMALY.cancelledBeforeShipping), orderCodes: [], lines: [], lineCodes: [] },
    { id: 'cancelledWithCost', orders: refs(ANOMALY.cancelledAfterLabel), orderCodes: ['ORDER_CANCELLED'], lines: [], lineCodes: [] },
    { id: 'pickupOrders', orders: found.pickupOrders, orderCodes: ['NO_CARRIER_COST'], lines: [], lineCodes: [] },
    { id: 'missingFromInvoices', orders: refs(ANOMALY.missingFromInvoices), orderCodes: ['NO_CARRIER_COST'], lines: [], lineCodes: [] },
    { id: 'notInvoicedYet', orders: found.lateOrders, orderCodes: ['NO_CARRIER_COST'], lines: [], lineCodes: [] },
    { id: 'referenceTypo', orders: refs(ANOMALY.referenceTypo), orderCodes: ['NO_CARRIER_COST'], lines: ['1O77'], lineCodes: ['UNMATCHED_CARRIER_LINE'] },
    { id: 'currencyMismatch', orders: refs(...ANOMALY.currencyMismatch), orderCodes: ['CURRENCY_MISMATCH'], lines: [], lineCodes: [] },
    { id: 'possibleDuplicate', orders: refs(ANOMALY.possibleDuplicate), orderCodes: ['POSSIBLE_DUPLICATE_CHARGE'], lines: [], lineCodes: [] },
    { id: 'duplicateLineId', orders: refs(ANOMALY.duplicateLineId), orderCodes: ['DUPLICATE_LINE_ID'], lines: [], lineCodes: [] },
    { id: 'invalidAmount', orders: refs(ANOMALY.invalidAmount), orderCodes: ['INVALID_CARRIER_AMOUNT'], lines: [], lineCodes: [] },
    { id: 'sharedTracking', orders: refs(...ANOMALY.sharedTracking), orderCodes: ['DUPLICATE_TRACKING_IN_ORDERS'], lines: [], lineCodes: [] },
    { id: 'partiallyBilled', orders: refs(ANOMALY.partiallyBilled), orderCodes: ['TRACKING_WITHOUT_CARRIER_LINE'], lines: [], lineCodes: [] },
    { id: 'duties', orders: refs(...ANOMALY.duties), orderCodes: ['DUTIES_EXCLUDED'], lines: [], lineCodes: [] },
    { id: 'credits', orders: refs(ANOMALY.creditRemote, ANOMALY.creditAddress), orderCodes: ['CREDIT_APPLIED'], lines: [], lineCodes: [] },
    { id: 'negativeNetCost', orders: refs(ANOMALY.negativeNet), orderCodes: ['NEGATIVE_NET_COST'], lines: [], lineCodes: [] },
    { id: 'roundedAmount', orders: refs(ANOMALY.roundedFuel), orderCodes: ['ROUNDED_AMOUNT'], lines: [], lineCodes: [] },
    { id: 'returns', orders: refs(...ANOMALY.returns), orderCodes: [], lines: [], lineCodes: [] },
    { id: 'unknownReferences', orders: [], orderCodes: [], lines: ['#0987', '#0995'], lineCodes: ['UNMATCHED_CARRIER_LINE'] },
    { id: 'unknownTracking', orders: [], orderCodes: [], lines: ['PA999999999CH'], lineCodes: ['UNMATCHED_CARRIER_LINE'] },
    { id: 'scientificNotation', orders: [], orderCodes: [], lines: ['9,87654E+11'], lineCodes: ['SCIENTIFIC_NOTATION_ID'] },
    { id: 'unmatchedCredit', orders: [], orderCodes: [], lines: ['#0991'], lineCodes: ['UNMATCHED_CARRIER_LINE'] },
  ];
}
