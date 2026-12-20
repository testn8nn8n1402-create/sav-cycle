import { CSV_FORMATS, encodeCsv, type CsvFormat } from '../domain/report/csv-export';
import {
  ISSUE_REPORT_COLUMNS,
  LINE_REPORT_COLUMNS,
  ORDER_REPORT_COLUMNS,
  SUMMARY_REPORT_COLUMNS,
  issueReportRows,
  lineReportRows,
  orderReportRows,
  summaryReportRows,
  type ReportLabels,
} from '../domain/report/reports';
import type { AnalysisResult, CarrierLineResult, Issue, OrderResult } from '../domain/types';
import type { Messages } from '../i18n/locales/fr';
import { saveTextFile, todayStamp, type SaveOutcome } from './download';

export type ReportKind = 'orders' | 'lines' | 'issues' | 'summary';
export type ReportFormat = keyof typeof CSV_FORMATS;

export function reportLabels(t: Messages): ReportLabels & { yes: string; no: string } {
  return {
    status: (status) => t.status[status],
    lineStatus: (status) => t.lineStatus[status],
    issue: (code) => t.issues[code].title,
    severity: (severity) => t.severity[severity],
    category: (category) => t.categories[category],
    matchMethod: (method) => t.matchMethod[method],
    yes: t.common.yes,
    no: t.common.no,
  };
}

export interface ReportSubset {
  orders?: readonly OrderResult[];
  lines?: readonly CarrierLineResult[];
  issues?: readonly Issue[];
}

/** Builds a CSV report in the chosen format (headers in the interface language). */
export function buildReport(kind: ReportKind, result: AnalysisResult, t: Messages, format: CsvFormat, subset: ReportSubset = {}): string {
  const labels = reportLabels(t);
  switch (kind) {
    case 'orders':
      return encodeCsv(ORDER_REPORT_COLUMNS.map((column) => t.report.orders[column]), orderReportRows(result, subset.orders ?? result.orders, labels), format);
    case 'lines':
      return encodeCsv(LINE_REPORT_COLUMNS.map((column) => t.report.lines[column]), lineReportRows(result, subset.lines ?? result.lines, labels), format);
    case 'issues':
      return encodeCsv(ISSUE_REPORT_COLUMNS.map((column) => t.report.issues[column]), issueReportRows(result, subset.issues ?? result.issues, labels), format);
    case 'summary':
      return encodeCsv(SUMMARY_REPORT_COLUMNS.map((column) => t.report.summary[column]), summaryReportRows(result), format);
  }
}

export function downloadReport(kind: ReportKind, result: AnalysisResult, t: Messages, format: ReportFormat, subset?: ReportSubset): Promise<SaveOutcome> {
  const content = buildReport(kind, result, t, CSV_FORMATS[format], subset);
  return saveTextFile(`${t.report.files[kind]}-${todayStamp()}.csv`, content);
}
