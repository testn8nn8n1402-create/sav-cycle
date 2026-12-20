import { useMemo, useState } from 'react';
import { useSaveAvailability } from '../app/download';
import { downloadReport } from '../app/reports';
import { useAppState } from '../app/state';
import { EmptyState } from '../components/EmptyState';
import { IconChevronDown, IconDownload } from '../components/icons';
import { RowsReference } from '../components/IssueText';
import { SeverityBadge } from '../components/status';
import { Badge, Button, Card, Field, PageHeader, Select, TABLE, cx } from '../components/ui';
import type { AnalysisResult, Issue, IssueCategory, IssueCode, IssueSeverity } from '../domain/types';
import { useI18n } from '../i18n';

const CATEGORIES: IssueCategory[] = ['billing', 'matching', 'data', 'consistency', 'info'];
const SEVERITY_RANK: Record<IssueSeverity, number> = { error: 0, warning: 1, info: 2 };
const FIRST_SHOWN = 5;
const MORE_STEP = 20;

interface CodeGroup {
  code: IssueCode;
  severity: IssueSeverity;
  blocking: boolean;
  issues: Issue[];
}

function groupByCode(issues: readonly Issue[]): CodeGroup[] {
  const groups = new Map<IssueCode, CodeGroup>();
  for (const issue of issues) {
    const group = groups.get(issue.code) ?? { code: issue.code, severity: issue.severity, blocking: false, issues: [] };
    group.issues.push(issue);
    group.blocking ||= issue.blocking;
    if (SEVERITY_RANK[issue.severity] < SEVERITY_RANK[group.severity]) group.severity = issue.severity;
    groups.set(issue.code, group);
  }
  return [...groups.values()].sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || b.issues.length - a.issues.length);
}

function IssueGroup({ group, result }: { group: CodeGroup; result: AnalysisResult }) {
  const { t, f } = useI18n();
  const [shown, setShown] = useState(FIRST_SHOWN);
  const text = t.issues[group.code];
  const refOf = useMemo(() => new Map(result.orders.map((order) => [order.key, order.ref])), [result]);
  const remaining = group.issues.length - shown;
  return (
    <details className="group border-t border-slate-100 first:border-t-0">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-3 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
        {/* On phones the badge, title and count are stacked so the title keeps the full width. */}
        <span className="flex min-w-0 flex-1 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3">
          <SeverityBadge severity={group.severity} />
          <span className="min-w-0 text-sm font-medium text-slate-900 sm:flex-1">{text.title}</span>
          <span className="text-xs text-slate-600 tabular-nums sm:hidden">{t.controls.occurrences(group.issues.length)}</span>
        </span>
        {group.blocking && <Badge className="border-amber-200 bg-amber-50 text-amber-900 max-sm:hidden">{t.controls.blockingShort}</Badge>}
        <span className="text-sm whitespace-nowrap text-slate-600 tabular-nums max-sm:hidden">{t.controls.occurrences(group.issues.length)}</span>
        <IconChevronDown size={16} className="shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-3 px-5 pb-4">
        <p className="text-xs text-slate-600">{group.blocking ? t.controls.blocking : t.controls.nonBlocking}</p>
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
          <span className="font-medium text-slate-900">{t.controls.whatToDo}</span> {text.action}
        </p>
        <ul className="space-y-2">
          {group.issues.slice(0, shown).map((issue) => (
            <li key={issue.id} className="rounded-lg border border-slate-200 px-3 py-2">
              <p className="text-sm text-slate-800">{text.detail(issue, f)}</p>
              {issue.orderKeys.length > 0 && (
                <p className="mt-1 text-xs text-slate-600">
                  {t.controls.ordersConcerned}
                  {f.colon}
                  <span className="font-medium text-slate-800">{issue.orderKeys.map((key) => refOf.get(key) ?? key).join(', ')}</span>
                </p>
              )}
              <div className="mt-0.5">
                <RowsReference issue={issue} />
              </div>
            </li>
          ))}
        </ul>
        {remaining > 0 && (
          <Button size="sm" variant="ghost" onClick={() => setShown(shown + MORE_STEP)}>
            {t.controls.showMore(Math.min(MORE_STEP, remaining))}
          </Button>
        )}
      </div>
    </details>
  );
}

function UnmatchedLines({ result }: { result: AnalysisResult }) {
  const { t, f } = useI18n();
  const canSave = useSaveAvailability() === 'available';
  const [shown, setShown] = useState(50);
  const lines = result.lines.filter((line) => line.status !== 'matched');
  if (lines.length === 0) return null;
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{t.controls.unmatchedTitle}</h2>
          <p className="mt-1 text-sm text-slate-600">{t.controls.unmatchedLead}</p>
        </div>
        {canSave && (
          <Button size="sm" onClick={() => void downloadReport('lines', result, t, f.lang === 'fr' ? 'excelEurope' : 'standard', { lines })}>
            <IconDownload size={16} />
            {t.controls.exportLines}
          </Button>
        )}
      </div>
      <div className={cx(TABLE.wrap, 'mt-4')}>
        <table className={TABLE.table}>
          <thead>
            <tr>
              <th className={TABLE.th}>{t.controls.colRow}</th>
              <th className={TABLE.th}>{t.controls.colDate}</th>
              <th className={TABLE.th}>{t.controls.colCarrier}</th>
              <th className={TABLE.th}>{t.controls.colReference}</th>
              <th className={TABLE.th}>{t.controls.colTracking}</th>
              <th className={TABLE.th}>{t.controls.colLabel}</th>
              <th className={TABLE.thNum}>{t.controls.colAmount}</th>
              <th className={TABLE.th}>{t.controls.colReason}</th>
            </tr>
          </thead>
          <tbody>
            {lines.slice(0, shown).map((line) => (
              <tr key={line.index}>
                <td className={cx(TABLE.td, 'tabular-nums')}>{line.row}</td>
                <td className={cx(TABLE.td, 'whitespace-nowrap tabular-nums')}>{f.date(line.date)}</td>
                <td className={TABLE.td}>{line.carrier}</td>
                <td className={cx(TABLE.td, 'font-mono text-xs')}>{line.refRaw ?? t.common.none}</td>
                <td className={cx(TABLE.td, 'font-mono text-xs')}>{line.tracking ?? t.common.none}</td>
                <td className={TABLE.td}>{line.label ?? t.common.none}</td>
                <td className={TABLE.tdNum}>{f.money(line.amountOriginal, line.currency)}</td>
                <td className={TABLE.td}>{t.lineStatus[line.status]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {lines.length > shown && (
        <div className="border-t border-slate-200 px-5 py-3">
          <Button size="sm" variant="ghost" onClick={() => setShown(shown + 100)}>
            {t.controls.showMore(Math.min(100, lines.length - shown))}
          </Button>
        </div>
      )}
    </Card>
  );
}

export function ControlsPage() {
  const { t, f } = useI18n();
  const canSave = useSaveAvailability() === 'available';
  const { state } = useAppState();
  const { result } = state;
  const [category, setCategory] = useState<IssueCategory | ''>('');

  const grouped = useMemo(() => {
    if (!result) return [];
    return CATEGORIES.filter((value) => !category || value === category).map((value) => ({
      category: value,
      groups: groupByCode(result.issues.filter((issue) => issue.category === value)),
    }));
  }, [result, category]);

  if (!result) {
    return (
      <div>
        <PageHeader title={t.controls.title} />
        <EmptyState />
      </div>
    );
  }

  const format = f.lang === 'fr' ? 'excelEurope' : 'standard';

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.controls.title}
        lead={t.controls.lead}
        actions={
          canSave && (
            <Button onClick={() => void downloadReport('issues', result, t, format)} disabled={result.issues.length === 0}>
              <IconDownload size={16} />
              {t.controls.exportIssues}
            </Button>
          )
        }
      />

      <div className="max-w-xs">
        <Field htmlFor="controls-category" label={t.controls.filterLabel}>
          <Select id="controls-category" value={category} onChange={(event) => setCategory(event.target.value as IssueCategory | '')}>
            <option value="">{t.controls.filterAll}</option>
            {CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {t.controls.groups[value]}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {result.issues.length === 0 && <Card className="p-6 text-sm text-slate-600">{t.controls.none}</Card>}

      {result.issues.length > 0 &&
        grouped.map(({ category: value, groups }) => {
          const total = groups.reduce((sum, group) => sum + group.issues.length, 0);
          return (
            <Card key={value} className="overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3">
                <h2 className="text-base font-semibold text-slate-900">{t.controls.groups[value]}</h2>
                <span className="text-sm text-slate-600 tabular-nums">{t.controls.occurrences(total)}</span>
              </div>
              {groups.length === 0 ? (
                <p className="px-5 py-4 text-sm text-slate-500">{t.controls.empty}</p>
              ) : (
                groups.map((group) => <IssueGroup key={group.code} group={group} result={result} />)
              )}
            </Card>
          );
        })}

      <UnmatchedLines result={result} />

      {state.demo && (
        <Card className="p-5">
          <h2 className="text-base font-semibold text-slate-900">{t.controls.demoTitle}</h2>
          <p className="mt-1 text-sm text-slate-600">{t.controls.demoLead}</p>
          <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {state.demo.anomalies.map((anomaly) => (
              <li key={anomaly.id} className="rounded-lg border border-slate-200 px-3 py-2">
                <p className="text-sm text-slate-800">{t.demoAnomalies[anomaly.id]}</p>
                {(anomaly.orders.length > 0 || anomaly.lines.length > 0) && (
                  <p className="mt-1 font-mono text-xs break-words text-slate-500">
                    {[...anomaly.orders, ...anomaly.lines].join(' · ')}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
