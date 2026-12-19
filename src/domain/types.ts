import type { ChargeCategory } from './parsers/charge-category';

/* ------------------------------------------------------------------------------------------------
 * Settings
 * ---------------------------------------------------------------------------------------------- */

/** Whether the amounts of a file include VAT ("gross", TTC) or not ("net", HT). */
export type TaxBasis = 'net' | 'gross' | 'unknown';

export interface VatRateOverride {
  currency: string;
  /** Basis points: 8.1 % = 810. */
  rateBp: number;
}

export interface TaxSideSettings {
  basis: TaxBasis;
  /** Rate used to convert amounts when no per-row tax amount is available. */
  defaultRateBp: number | null;
  /** Rates by currency (e.g. CHF 8.1 %, EUR 0 % for exports). */
  rateOverrides: VatRateOverride[];
}

export interface TaxSettings {
  /**
   * Basis on which customer shipping and carrier costs are compared.
   * "net" suits VAT-registered merchants (VAT is recovered), "gross" merchants who cannot recover it.
   */
  comparisonBasis: 'net' | 'gross';
  orders: TaxSideSettings;
  carrier: TaxSideSettings;
}

/**
 * How order-level amounts spread over several rows of the same order are read.
 * - orderLevel: the amount belongs to the order (Shopify repeats or blanks it on line-item rows);
 *   identical values are counted once and different values are flagged.
 * - sumLines: every row carries its own share and values are added up.
 */
export type MultiRowMode = 'orderLevel' | 'sumLines';

export interface AnalysisSettings {
  tax: TaxSettings;
  multiRowMode: MultiRowMode;
}

/* ------------------------------------------------------------------------------------------------
 * Normalized input rows (one per source row, after column mapping and typing)
 * ---------------------------------------------------------------------------------------------- */

export type AmountCell =
  | { state: 'empty' }
  | { state: 'ok'; value: number; rounded: boolean }
  | { state: 'invalid'; raw: string };

export type CellProblem =
  | { type: 'invalid_date'; field: string; raw: string }
  | { type: 'invalid_currency'; field: string; raw: string }
  | { type: 'ambiguous_currency'; field: string; raw: string }
  | { type: 'currency_hint_conflict'; field: string; raw: string; hint: string; currency: string }
  | { type: 'scientific_notation'; field: string; raw: string }
  | { type: 'multiple_ids'; field: string; raw: string };

export interface OrderRow {
  /** Spreadsheet row number in the orders file (header = 1). */
  row: number;
  refRaw: string;
  /** Normalized reference key; null when the row has no reference. */
  ref: string | null;
  date: string | null;
  shipping: AmountCell;
  shippingTax: AmountCell;
  subtotal: AmountCell;
  /** Currency of the row; null when invalid. */
  currency: string | null;
  currencySource: 'column' | 'default' | 'invalid';
  trackingNumbers: string[];
  cancelled: boolean;
  /** Hash of every raw cell of the row, to spot rows exported twice. */
  rawFingerprint: string;
  problems: CellProblem[];
}

export interface CarrierRow {
  /** Spreadsheet row number in the carrier file (header = 1). */
  row: number;
  lineId: string | null;
  invoiceNumber: string | null;
  tracking: string | null;
  refRaw: string | null;
  /** Normalized order reference keys found in the reference cell (usually one). */
  refs: string[];
  date: string | null;
  amount: AmountCell;
  vatAmount: AmountCell;
  currency: string | null;
  currencySource: 'column' | 'default' | 'invalid';
  carrier: string;
  label: string | null;
  category: ChargeCategory;
  problems: CellProblem[];
}

/* ------------------------------------------------------------------------------------------------
 * Issues
 * ---------------------------------------------------------------------------------------------- */

export type IssueCode =
  // order data
  | 'ROWS_WITHOUT_REFERENCE'
  | 'CONFLICTING_ORDER_VALUES'
  | 'REPEATED_ORDER_VALUE'
  | 'MISSING_CUSTOMER_SHIPPING'
  | 'INVALID_CUSTOMER_SHIPPING'
  | 'NEGATIVE_CUSTOMER_SHIPPING'
  | 'AMBIGUOUS_ORDER_REFERENCE'
  | 'DUPLICATE_TRACKING_IN_ORDERS'
  | 'TRACKING_WITHOUT_CARRIER_LINE'
  | 'DUPLICATE_ORDER_ROW'
  | 'ORDER_CANCELLED'
  | 'MISSING_DATE'
  | 'INVALID_DATE'
  | 'INVALID_SUBTOTAL'
  | 'CURRENCY_DEFAULTED'
  | 'CURRENCY_ASSUMED'
  | 'INVALID_CURRENCY'
  | 'AMBIGUOUS_CURRENCY'
  | 'CURRENCY_HINT_CONFLICT'
  | 'SCIENTIFIC_NOTATION_ID'
  | 'MULTIPLE_IDS_IN_CELL'
  | 'ROUNDED_AMOUNT'
  // matching
  | 'NO_CARRIER_COST'
  | 'UNMATCHED_CARRIER_LINE'
  | 'CONFLICTING_MATCH'
  | 'TRACKING_LINKED_TO_MULTIPLE_ORDERS'
  | 'MATCHED_BY_TRACKING_ONLY'
  // carrier billing signals (never proof of an error)
  | 'DUPLICATE_LINE_ID'
  | 'POSSIBLE_DUPLICATE_CHARGE'
  | 'LINE_ID_NOT_UNIQUE'
  | 'INVALID_CARRIER_AMOUNT'
  | 'NEGATIVE_NET_COST'
  | 'CREDIT_APPLIED'
  | 'DUTIES_EXCLUDED'
  | 'VAT_LINES_EXCLUDED'
  // consistency
  | 'CURRENCY_MISMATCH'
  | 'TAX_BASIS_UNKNOWN'
  | 'VAT_RATE_MISSING'
  | 'INVALID_TAX_AMOUNT';

export type IssueSeverity = 'error' | 'warning' | 'info';

/** Groups shown on the "Contrôles" page. */
export type IssueCategory = 'billing' | 'matching' | 'data' | 'consistency' | 'info';

export type IssueParamValue = string | number | boolean | readonly string[] | readonly number[];
export type IssueParams = Readonly<Record<string, IssueParamValue>>;

export interface Issue {
  /** Stable identifier, unique within an analysis. */
  id: string;
  code: IssueCode;
  severity: IssueSeverity;
  category: IssueCategory;
  /** A blocking issue moves every order of `orderKeys` out of the confirmed totals ("à vérifier"). */
  blocking: boolean;
  scope: 'order' | 'line' | 'file';
  /** File the issue mainly concerns. */
  file: 'orders' | 'carrier' | null;
  /** Orders concerned (several for conflicts and shared identifiers). */
  orderKeys: string[];
  /** Carrier lines concerned (indexes in {@link AnalysisResult.lines}). */
  lineIndexes: number[];
  /** Spreadsheet rows concerned in the orders file (header = row 1). */
  orderRows: number[];
  /** Spreadsheet rows concerned in the carrier file (header = row 1). */
  carrierRows: number[];
  params: IssueParams;
}

/* ------------------------------------------------------------------------------------------------
 * Results
 * ---------------------------------------------------------------------------------------------- */

export type OrderStatus = 'confirmed' | 'review' | 'unmatched' | 'excluded';
export type LineStatus = 'matched' | 'unmatched' | 'conflict';
export type MatchMethod = 'reference' | 'tracking' | 'propagated';

export type CategoryAmounts = Record<ChargeCategory, number>;

export interface OrderResult {
  key: string;
  /** Reference as written in the orders file (first row). */
  ref: string;
  rows: number[];
  date: string | null;
  currency: string | null;
  /** Shipping paid by the customer, as in the file (file tax basis). */
  chargedOriginal: number | null;
  /** Merchandise subtotal as in the file (used by the simulator). */
  subtotal: number | null;
  /** Shipping paid by the customer on the comparison basis. */
  charged: number | null;
  /** Carrier cost on the comparison basis (shipping-cost lines only); null when not computable. */
  cost: number | null;
  /** cost − charged (positive = not covered by the customer). */
  gap: number | null;
  /** max(0, gap) */
  uncovered: number;
  lineIndexes: number[];
  /** Distinct tracking numbers seen for this order (order file and matched lines). */
  trackingNumbers: string[];
  /** Number of parcels when tracking numbers are known, otherwise null. */
  parcels: number | null;
  carriers: string[];
  /** Carrier with the largest share of the cost (alphabetical tie-break). */
  primaryCarrier: string | null;
  costByCategory: CategoryAmounts;
  /** Sum of negative shipping-cost lines (credits), ≤ 0, comparison basis. */
  credits: number;
  /** Duties and VAT lines attributed to the order, excluded from the cost (comparison basis when computable). */
  excludedCharges: number;
  matchMethods: MatchMethod[];
  status: OrderStatus;
  issueIds: string[];
  /** Codes of the blocking issues that moved the order to "review". */
  blockingCodes: IssueCode[];
}

export interface CarrierLineResult {
  index: number;
  row: number;
  lineId: string | null;
  invoiceNumber: string | null;
  tracking: string | null;
  refRaw: string | null;
  date: string | null;
  currency: string | null;
  carrier: string;
  label: string | null;
  category: ChargeCategory;
  /** Amount as in the file; null when missing or invalid. */
  amountOriginal: number | null;
  /**
   * Amount on the comparison basis; null when the amount is missing or invalid.
   * When `basisConfirmed` is false the value is the unconverted amount (indicative only).
   */
  amount: number | null;
  basisConfirmed: boolean;
  /** True when the line counts as a shipping cost (not duties / VAT, valid amount). */
  countsAsShippingCost: boolean;
  status: LineStatus;
  orderKey: string | null;
  candidateOrderKeys: string[];
  matchMethod: MatchMethod | null;
  duplicateGroup: number | null;
  issueIds: string[];
}

export interface PeriodBreakdown {
  /** "2026-09" (month) or "2026-W38" (ISO week). */
  period: string;
  /** First day of the period (ISO date), for display and sorting. */
  start: string;
  orders: number;
  charged: number;
  cost: number;
  uncovered: number;
  net: number;
}

export interface CarrierBreakdown {
  carrier: string;
  orders: number;
  charged: number;
  cost: number;
  uncovered: number;
  net: number;
}

export interface CarrierComposition {
  carrier: string;
  lines: number;
  total: number;
  byCategory: CategoryAmounts;
  credits: number;
}

export interface CurrencySummary {
  currency: string;
  orders: { total: number; confirmed: number; review: number; unmatched: number; excluded: number };
  confirmed: {
    charged: number;
    cost: number;
    /** Σ max(0, cost − charged) over confirmed orders. */
    uncovered: number;
    /** Σ max(0, charged − cost) over confirmed orders. */
    surplus: number;
    /** charged − cost */
    net: number;
    ordersWithUncovered: number;
    parcels: number;
  };
  /** uncovered / cost — share of the carrier cost not covered order by order. */
  uncoveredShare: number | null;
  /** charged / cost */
  coverageRate: number | null;
  /** Indicative sums of the orders to review (excluded from the confirmed totals). */
  review: { orders: number; charged: number; cost: number };
  unmatchedLines: { count: number; amount: number };
  excludedCharges: { duties: number; vat: number };
  costByCategory: CategoryAmounts;
  byCarrier: CarrierBreakdown[];
  composition: CarrierComposition[];
  byMonth: PeriodBreakdown[];
  byWeek: PeriodBreakdown[];
  undatedConfirmedOrders: number;
}

export interface DateRange {
  min: string;
  max: string;
}

export interface AnalysisResult {
  engineVersion: string;
  settings: AnalysisSettings;
  orders: OrderResult[];
  lines: CarrierLineResult[];
  issues: Issue[];
  /** Sorted by number of orders, descending. */
  currencies: CurrencySummary[];
  counts: {
    orderRows: number;
    carrierRows: number;
    orders: number;
    lines: number;
    /** Orders whose currency could not be determined (not part of any currency summary). */
    ordersWithoutCurrency: number;
  };
  periods: { orders: DateRange | null; carrier: DateRange | null };
  capabilities: {
    hasSubtotal: boolean;
    hasOrderTracking: boolean;
    hasChargeLabels: boolean;
    hasOrderDates: boolean;
  };
}
