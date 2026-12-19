import type { Issue, IssueCategory, IssueCode, IssueParams, IssueSeverity } from '../types';

interface IssueDefinition {
  severity: IssueSeverity;
  category: IssueCategory;
  /** Default effect on the order: blocking issues exclude it from the confirmed totals. */
  blocking: boolean;
}

/**
 * Single source of truth for the effect of each issue. Changing a "blocking" flag here changes
 * which orders are confirmed — keep it in sync with the documentation (README, "Règles d'analyse").
 */
export const ISSUE_DEFINITIONS: Readonly<Record<IssueCode, IssueDefinition>> = {
  ROWS_WITHOUT_REFERENCE: { severity: 'warning', category: 'data', blocking: false },
  CONFLICTING_ORDER_VALUES: { severity: 'error', category: 'data', blocking: true },
  REPEATED_ORDER_VALUE: { severity: 'info', category: 'info', blocking: false },
  MISSING_CUSTOMER_SHIPPING: { severity: 'error', category: 'data', blocking: true },
  INVALID_CUSTOMER_SHIPPING: { severity: 'error', category: 'data', blocking: true },
  NEGATIVE_CUSTOMER_SHIPPING: { severity: 'warning', category: 'data', blocking: true },
  AMBIGUOUS_ORDER_REFERENCE: { severity: 'warning', category: 'matching', blocking: true },
  DUPLICATE_TRACKING_IN_ORDERS: { severity: 'warning', category: 'matching', blocking: true },
  TRACKING_WITHOUT_CARRIER_LINE: { severity: 'warning', category: 'matching', blocking: true },
  DUPLICATE_ORDER_ROW: { severity: 'info', category: 'data', blocking: false },
  ORDER_CANCELLED: { severity: 'info', category: 'info', blocking: false },
  MISSING_DATE: { severity: 'info', category: 'data', blocking: false },
  INVALID_DATE: { severity: 'warning', category: 'data', blocking: false },
  INVALID_SUBTOTAL: { severity: 'warning', category: 'data', blocking: false },
  CURRENCY_DEFAULTED: { severity: 'info', category: 'consistency', blocking: false },
  CURRENCY_ASSUMED: { severity: 'info', category: 'consistency', blocking: false },
  INVALID_CURRENCY: { severity: 'error', category: 'consistency', blocking: true },
  AMBIGUOUS_CURRENCY: { severity: 'error', category: 'consistency', blocking: true },
  CURRENCY_HINT_CONFLICT: { severity: 'warning', category: 'consistency', blocking: true },
  SCIENTIFIC_NOTATION_ID: { severity: 'warning', category: 'data', blocking: false },
  MULTIPLE_IDS_IN_CELL: { severity: 'info', category: 'matching', blocking: false },
  ROUNDED_AMOUNT: { severity: 'info', category: 'data', blocking: false },
  NO_CARRIER_COST: { severity: 'warning', category: 'matching', blocking: false },
  UNMATCHED_CARRIER_LINE: { severity: 'warning', category: 'matching', blocking: false },
  CONFLICTING_MATCH: { severity: 'warning', category: 'matching', blocking: true },
  TRACKING_LINKED_TO_MULTIPLE_ORDERS: { severity: 'warning', category: 'matching', blocking: true },
  MATCHED_BY_TRACKING_ONLY: { severity: 'info', category: 'matching', blocking: false },
  DUPLICATE_LINE_ID: { severity: 'warning', category: 'billing', blocking: true },
  POSSIBLE_DUPLICATE_CHARGE: { severity: 'warning', category: 'billing', blocking: true },
  LINE_ID_NOT_UNIQUE: { severity: 'info', category: 'data', blocking: false },
  INVALID_CARRIER_AMOUNT: { severity: 'error', category: 'data', blocking: false },
  NEGATIVE_NET_COST: { severity: 'warning', category: 'billing', blocking: true },
  CREDIT_APPLIED: { severity: 'info', category: 'billing', blocking: false },
  DUTIES_EXCLUDED: { severity: 'info', category: 'info', blocking: false },
  VAT_LINES_EXCLUDED: { severity: 'info', category: 'info', blocking: false },
  CURRENCY_MISMATCH: { severity: 'error', category: 'consistency', blocking: true },
  TAX_BASIS_UNKNOWN: { severity: 'warning', category: 'consistency', blocking: true },
  VAT_RATE_MISSING: { severity: 'warning', category: 'consistency', blocking: true },
  INVALID_TAX_AMOUNT: { severity: 'warning', category: 'data', blocking: false },
};

export interface IssueInit {
  scope: Issue['scope'];
  file?: Issue['file'];
  orderKeys?: readonly string[];
  lineIndexes?: readonly number[];
  orderRows?: readonly number[];
  carrierRows?: readonly number[];
  params?: IssueParams;
  /** Overrides the default of {@link ISSUE_DEFINITIONS}. */
  blocking?: boolean;
  severity?: IssueSeverity;
}

const SEVERITY_ORDER: Record<IssueSeverity, number> = { error: 0, warning: 1, info: 2 };
const CATEGORY_ORDER: Record<IssueCategory, number> = { billing: 0, matching: 1, consistency: 2, data: 3, info: 4 };

function firstRow(issue: Issue): number {
  return issue.file === 'carrier' ? (issue.carrierRows[0] ?? 0) : (issue.orderRows[0] ?? issue.carrierRows[0] ?? 0);
}

/** Collects issues with deterministic identifiers (creation order). */
export class IssueCollector {
  private readonly items: Issue[] = [];

  get size(): number {
    return this.items.length;
  }

  add(code: IssueCode, init: IssueInit): Issue {
    const definition = ISSUE_DEFINITIONS[code];
    const issue: Issue = {
      id: `I${this.items.length + 1}`,
      code,
      severity: init.severity ?? definition.severity,
      category: definition.category,
      blocking: init.blocking ?? definition.blocking,
      scope: init.scope,
      file: init.file ?? null,
      orderKeys: [...new Set(init.orderKeys ?? [])],
      lineIndexes: [...new Set(init.lineIndexes ?? [])].sort((a, b) => a - b),
      orderRows: [...new Set(init.orderRows ?? [])].sort((a, b) => a - b),
      carrierRows: [...new Set(init.carrierRows ?? [])].sort((a, b) => a - b),
      params: init.params ?? {},
    };
    this.items.push(issue);
    return issue;
  }

  /** Issues sorted by severity, category, code and first row — stable for identical inputs. */
  sorted(): Issue[] {
    return [...this.items].sort(
      (a, b) =>
        SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
        CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category] ||
        a.code.localeCompare(b.code) ||
        firstRow(a) - firstRow(b) ||
        Number(a.id.slice(1)) - Number(b.id.slice(1)),
    );
  }
}
