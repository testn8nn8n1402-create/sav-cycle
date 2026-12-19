import type { AnalysisResult, CarrierLineResult, Issue, IssueCode, OrderResult, OrderStatus } from '../types';
import { amount, integer, ratio, text, type ExportCell } from './csv-export';

/**
 * Report tables. Column ids are language-neutral; the UI provides the translated headers and
 * labels, so the same builders serve every language. No personal data is exported: only
 * references, tracking numbers, dates, carriers and amounts.
 */

export interface ReportLabels {
  status: (status: OrderStatus) => string;
  lineStatus: (status: CarrierLineResult['status']) => string;
  issue: (code: IssueCode) => string;
  severity: (severity: Issue['severity']) => string;
  category: (category: CarrierLineResult['category']) => string;
  matchMethod: (method: NonNullable<CarrierLineResult['matchMethod']>) => string;
}

export const ORDER_REPORT_COLUMNS = [
  'orderRef', 'date', 'currency', 'status', 'chargedOriginal', 'charged', 'cost', 'gap', 'uncovered',
  'parcels', 'trackingNumbers', 'carriers', 'primaryCarrier', 'lineCount', 'credits', 'excludedCharges',
  'issues', 'orderRows',
] as const;
export type OrderReportColumn = (typeof ORDER_REPORT_COLUMNS)[number];

export function orderReportRows(result: AnalysisResult, orders: readonly OrderResult[], labels: ReportLabels): ExportCell[][] {
  const issueById = new Map(result.issues.map((issue) => [issue.id, issue]));
  return orders.map((order) => {
    const codes = [...new Set(order.issueIds.map((id) => issueById.get(id)?.code).filter((c): c is IssueCode => c !== undefined))];
    return [
      text(order.ref),
      text(order.date),
      text(order.currency),
      text(labels.status(order.status)),
      amount(order.chargedOriginal),
      amount(order.charged),
      amount(order.cost),
      amount(order.gap),
      amount(order.status === 'confirmed' ? order.uncovered : null),
      integer(order.parcels),
      text(order.trackingNumbers.join(' | ')),
      text(order.carriers.join(' | ')),
      text(order.primaryCarrier),
      integer(order.lineIndexes.length),
      amount(order.credits),
      amount(order.excludedCharges),
      text(codes.map(labels.issue).join(' | ')),
      text(order.rows.join(' ')),
    ];
  });
}

export const LINE_REPORT_COLUMNS = [
  'row', 'invoiceNumber', 'lineId', 'date', 'carrier', 'tracking', 'reference', 'label', 'category', 'currency',
  'amountOriginal', 'amount', 'status', 'orderRef', 'matchMethod', 'duplicateGroup', 'issues',
] as const;
export type LineReportColumn = (typeof LINE_REPORT_COLUMNS)[number];

export function lineReportRows(result: AnalysisResult, lines: readonly CarrierLineResult[], labels: ReportLabels): ExportCell[][] {
  const issueById = new Map(result.issues.map((issue) => [issue.id, issue]));
  const refByKey = new Map(result.orders.map((order) => [order.key, order.ref]));
  return lines.map((line) => [
    integer(line.row),
    text(line.invoiceNumber),
    text(line.lineId),
    text(line.date),
    text(line.carrier),
    text(line.tracking),
    text(line.refRaw),
    text(line.label),
    text(labels.category(line.category)),
    text(line.currency),
    amount(line.amountOriginal),
    amount(line.amount),
    text(labels.lineStatus(line.status)),
    text(line.orderKey ? (refByKey.get(line.orderKey) ?? line.orderKey) : line.candidateOrderKeys.map((key) => refByKey.get(key) ?? key).join(' | ')),
    text(line.matchMethod ? labels.matchMethod(line.matchMethod) : null),
    integer(line.duplicateGroup),
    text([...new Set(line.issueIds.map((id) => issueById.get(id)?.code).filter((c): c is IssueCode => c !== undefined))].map(labels.issue).join(' | ')),
  ]);
}

export const ISSUE_REPORT_COLUMNS = ['severity', 'blocking', 'code', 'title', 'orders', 'orderRows', 'carrierRows'] as const;
export type IssueReportColumn = (typeof ISSUE_REPORT_COLUMNS)[number];

export function issueReportRows(result: AnalysisResult, issues: readonly Issue[], labels: ReportLabels & { yes: string; no: string }): ExportCell[][] {
  const refByKey = new Map(result.orders.map((order) => [order.key, order.ref]));
  return issues.map((issue) => [
    text(labels.severity(issue.severity)),
    text(issue.blocking ? labels.yes : labels.no),
    text(issue.code),
    text(labels.issue(issue.code)),
    text(issue.orderKeys.map((key) => refByKey.get(key) ?? key).join(' | ')),
    text(issue.orderRows.join(' ')),
    text(issue.carrierRows.join(' ')),
  ]);
}

export const SUMMARY_REPORT_COLUMNS = [
  'currency', 'orders', 'confirmedOrders', 'reviewOrders', 'unmatchedOrders', 'excludedOrders', 'charged', 'cost',
  'uncovered', 'uncoveredShare', 'net', 'coverageRate', 'reviewCharged', 'reviewCost', 'unmatchedLines',
  'unmatchedLinesAmount', 'comparisonBasis', 'engineVersion',
] as const;
export type SummaryReportColumn = (typeof SUMMARY_REPORT_COLUMNS)[number];

export function summaryReportRows(result: AnalysisResult): ExportCell[][] {
  return result.currencies.map((summary) => [
    text(summary.currency),
    integer(summary.orders.total),
    integer(summary.orders.confirmed),
    integer(summary.orders.review),
    integer(summary.orders.unmatched),
    integer(summary.orders.excluded),
    amount(summary.confirmed.charged),
    amount(summary.confirmed.cost),
    amount(summary.confirmed.uncovered),
    ratio(summary.uncoveredShare),
    amount(summary.confirmed.net),
    ratio(summary.coverageRate),
    amount(summary.review.charged),
    amount(summary.review.cost),
    integer(summary.unmatchedLines.count),
    amount(summary.unmatchedLines.amount),
    text(result.settings.tax.comparisonBasis),
    text(result.engineVersion),
  ]);
}
