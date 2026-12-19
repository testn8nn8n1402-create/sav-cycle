import { useId, useState, type ReactNode } from 'react';
import { useI18n } from '../../i18n';
import { IconChart, IconTable } from '../icons';
import { Button, Card } from '../ui';

export interface LegendItem {
  label: string;
  color: string;
  shape?: 'square' | 'line';
}

export function Legend({ items }: { items: LegendItem[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-700">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <Swatch color={item.color} shape={item.shape} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

export function Swatch({ color, shape = 'square' }: { color: string; shape?: 'square' | 'line' | undefined }) {
  return shape === 'line' ? (
    <span className="inline-block h-0.5 w-3.5 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
  ) : (
    <span className="inline-block size-2.5 rounded-[3px]" style={{ backgroundColor: color }} aria-hidden="true" />
  );
}

/**
 * Chart frame: title, legend, optional controls and a chart/table toggle. Every chart has a
 * table twin with the same numbers, for screen readers, printing and colour-vision deficiencies.
 */
export function ChartCard({
  title,
  subtitle,
  legend,
  controls,
  table,
  note,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  legend?: LegendItem[];
  controls?: ReactNode;
  table: ReactNode;
  note?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const titleId = useId();
  return (
    <Card aria-labelledby={titleId} className="flex flex-col">
      <div className="flex flex-col gap-3 px-5 pt-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 sm:flex-1">
          <h2 id={titleId} className="text-base font-semibold text-slate-900">
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {controls}
          <Button size="sm" variant="ghost" onClick={() => setView(view === 'chart' ? 'table' : 'chart')} aria-pressed={view === 'table'}>
            {view === 'chart' ? <IconTable size={16} /> : <IconChart size={16} />}
            {view === 'chart' ? t.common.showTable : t.common.showChart}
          </Button>
        </div>
      </div>
      {legend && view === 'chart' && (
        <div className="px-5 pt-3">
          <Legend items={legend} />
        </div>
      )}
      <div className="px-2 pt-2 pb-4 sm:px-4">{view === 'chart' ? children : <div className="px-1 pt-2">{table}</div>}</div>
      {note && <p className="px-5 pb-4 text-xs text-slate-500">{note}</p>}
    </Card>
  );
}
