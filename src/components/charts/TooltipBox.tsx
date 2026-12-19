import { Swatch } from './ChartCard';

export interface TooltipRow {
  key: string;
  label: string;
  value: string;
  color?: string;
  shape?: 'square' | 'line';
}

/** Tooltip content: values first, then their label, with a short colour key. */
export function TooltipBox({ title, rows, footer }: { title: string; rows: TooltipRow[]; footer?: TooltipRow[] }) {
  return (
    <div className="min-w-48 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="mb-1.5 font-medium text-slate-500">{title}</p>
      <ul className="space-y-1">
        {rows.map((row) => (
          <li key={row.key} className="flex items-center gap-2">
            {row.color ? <Swatch color={row.color} shape={row.shape} /> : <span className="inline-block w-2.5" />}
            <span className="font-semibold text-slate-900 tabular-nums">{row.value}</span>
            <span className="text-slate-600">{row.label}</span>
          </li>
        ))}
      </ul>
      {footer && footer.length > 0 && (
        <ul className="mt-1.5 space-y-1 border-t border-slate-100 pt-1.5">
          {footer.map((row) => (
            <li key={row.key} className="flex items-center gap-2 pl-[18px]">
              <span className="font-semibold text-slate-900 tabular-nums">{row.value}</span>
              <span className="text-slate-600">{row.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
