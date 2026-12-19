import type { AnalysisResult, Issue, IssueCode } from '../domain/types';

/** True when an issue concerns at least one order or carrier line of the currency. */
export function issueTouchesCurrency(result: AnalysisResult, issue: Issue, currency: string, orderCurrency: ReadonlyMap<string, string | null>): boolean {
  if (issue.orderKeys.some((key) => orderCurrency.get(key) === currency)) return true;
  return issue.lineIndexes.some((index) => result.lines[index]?.currency === currency);
}

export function orderCurrencyMap(result: AnalysisResult): Map<string, string | null> {
  return new Map(result.orders.map((order) => [order.key, order.currency]));
}

/** Number of issues with one of the codes, for one currency. */
export function countIssues(result: AnalysisResult, codes: readonly IssueCode[], currency: string): number {
  const orderCurrency = orderCurrencyMap(result);
  return result.issues.filter((issue) => codes.includes(issue.code) && issueTouchesCurrency(result, issue, currency, orderCurrency)).length;
}
