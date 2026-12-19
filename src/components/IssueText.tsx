import type { Issue } from '../domain/types';
import { useI18n } from '../i18n';
import { SeverityBadge } from './status';

/** One issue: severity, title, detail sentence, and where it comes from in the files. */
export function IssueItem({ issue, showAction = true }: { issue: Issue; showAction?: boolean }) {
  const { t, f } = useI18n();
  const text = t.issues[issue.code];
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={issue.severity} />
        <p className="text-sm font-semibold text-slate-900">{text.title}</p>
        {issue.blocking && <span className="text-xs font-medium text-amber-800">{t.controls.blocking}</span>}
      </div>
      <p className="text-sm text-slate-700">{text.detail(issue, f)}</p>
      <RowsReference issue={issue} />
      {showAction && (
        <p className="text-xs text-slate-600">
          <span className="font-medium text-slate-700">{t.controls.whatToDo}</span> {text.action}
        </p>
      )}
    </div>
  );
}

const MAX_ROWS_SHOWN = 12;

function shortList(values: readonly number[]): string {
  const shown = values.slice(0, MAX_ROWS_SHOWN).join(', ');
  return values.length > MAX_ROWS_SHOWN ? `${shown}, … (+${values.length - MAX_ROWS_SHOWN})` : shown;
}

export function RowsReference({ issue }: { issue: Issue }) {
  const { t, f } = useI18n();
  if (issue.orderRows.length === 0 && issue.carrierRows.length === 0) return null;
  return (
    <p className="text-xs text-slate-500">
      {issue.orderRows.length > 0 && (
        <span className="mr-3">
          {t.controls.orderRows}
          {f.colon}
          <span className="tabular-nums">{shortList(issue.orderRows)}</span>
        </span>
      )}
      {issue.carrierRows.length > 0 && (
        <span>
          {t.controls.carrierRows}
          {f.colon}
          <span className="tabular-nums">{shortList(issue.carrierRows)}</span>
        </span>
      )}
    </p>
  );
}
