import { useId, useState } from 'react';
import { useSaveAvailability } from '../app/download';
import { downloadReport, type ReportFormat, type ReportKind } from '../app/reports';
import { useAppState } from '../app/state';
import { useI18n } from '../i18n';
import { IconDownload } from './icons';
import { Button, Card, Field, Select } from './ui';

/** CSV exports of the whole analysis (orders, carrier lines, checks, summary). */
export function ExportPanel() {
  const { t, lang } = useI18n();
  const { state } = useAppState();
  const id = useId();
  const [format, setFormat] = useState<ReportFormat>(lang === 'fr' ? 'excelEurope' : 'standard');
  const availability = useSaveAvailability();
  const { result } = state;
  if (!result || availability === 'pending') return null;
  if (availability === 'unavailable') {
    return (
      <Card className="p-5">
        <h2 className="text-base font-semibold text-slate-900">{t.dashboard.exportTitle}</h2>
        <p className="mt-2 text-sm text-slate-600">{t.save.exportsUnavailable}</p>
      </Card>
    );
  }
  const kinds: Array<{ kind: ReportKind; label: string }> = [
    { kind: 'orders', label: t.dashboard.exportOrders },
    { kind: 'lines', label: t.dashboard.exportLines },
    { kind: 'issues', label: t.dashboard.exportIssues },
    { kind: 'summary', label: t.dashboard.exportSummary },
  ];
  return (
    <Card className="p-5">
      <h2 className="text-base font-semibold text-slate-900">{t.dashboard.exportTitle}</h2>
      <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-end">
        <Field htmlFor={`${id}-format`} label={t.dashboard.exportFormat} className="lg:w-80">
          <Select id={`${id}-format`} value={format} onChange={(event) => setFormat(event.target.value as ReportFormat)}>
            <option value="excelEurope">{t.dashboard.exportExcel}</option>
            <option value="standard">{t.dashboard.exportStandard}</option>
          </Select>
        </Field>
        <div className="flex flex-wrap gap-2">
          {kinds.map(({ kind, label }) => (
            <Button key={kind} onClick={() => void downloadReport(kind, result, t, format)}>
              <IconDownload size={16} />
              {label}
            </Button>
          ))}
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-500">{t.dashboard.exportNote}</p>
    </Card>
  );
}
