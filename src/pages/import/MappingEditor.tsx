import { useId } from 'react';
import type { LoadedFile } from '../../app/files';
import { Badge, Notice, Select, cx } from '../../components/ui';
import { IconCheck, IconEyeOff } from '../../components/icons';
import { columnValues, type RawTable } from '../../domain/csv/parse';
import { duplicateColumnAssignments, type ColumnMapping, type FieldDefinition } from '../../domain/mapping/fields';
import { isLikelyPersonalDataColumn } from '../../domain/mapping/headers';
import { useI18n } from '../../i18n';

/** First distinct non-empty values of a column, for the "examples" column of the mapping. */
export function sampleValues(table: RawTable, column: number, count = 3): string[] {
  const values: string[] = [];
  for (const value of columnValues(table, column, 200)) {
    const trimmed = value.trim();
    if (!values.includes(trimmed)) values.push(trimmed);
    if (values.length >= count) break;
  }
  return values;
}

interface MappingEditorProps<F extends string> {
  fields: readonly FieldDefinition<F>[];
  labels: Record<F, { label: string; help: string }>;
  file: LoadedFile<F, unknown>;
  onChange: (mapping: ColumnMapping<F>) => void;
}

export function MappingEditor<F extends string>({ fields, labels, file, onChange }: MappingEditorProps<F>) {
  const { t } = useI18n();
  const baseId = useId();
  const { table } = file.source;
  const duplicates = new Set(duplicateColumnAssignments(file.mapping));

  const setField = (field: F, value: string) => {
    const next: ColumnMapping<F> = { ...file.mapping };
    if (value === '') delete next[field];
    else next[field] = Number(value);
    onChange(next);
  };

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200">
      <div className="hidden grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)] gap-4 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold tracking-wide text-slate-600 uppercase md:grid">
        <span>{t.import.field}</span>
        <span>{t.import.column}</span>
        <span>{t.import.examples}</span>
      </div>
      <ul className="divide-y divide-slate-100">
        {fields.map((field) => {
          const selectId = `${baseId}-${field.id}`;
          const column = file.mapping[field.id];
          const detected = column !== undefined && file.suggested[field.id] === column;
          const header = column === undefined ? undefined : table.headers[column];
          const personal = header !== undefined && isLikelyPersonalDataColumn(header);
          const samples = column === undefined ? [] : sampleValues(table, column);
          return (
            <li key={field.id} className="grid grid-cols-1 gap-2 px-4 py-3 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)] md:items-center md:gap-4">
              <div>
                <label htmlFor={selectId} className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900">
                  {labels[field.id].label}
                  <span className={cx('text-xs font-normal', field.required ? 'text-red-700' : 'text-slate-500')}>
                    {field.required ? t.common.required : t.common.optional}
                  </span>
                </label>
                <p className="mt-0.5 text-xs text-slate-500">{labels[field.id].help}</p>
              </div>
              <div className="flex items-center gap-2">
                <Select
                  id={selectId}
                  value={column === undefined ? '' : String(column)}
                  onChange={(event) => setField(field.id, event.target.value)}
                  className={cx(column !== undefined && duplicates.has(column) && 'border-red-500')}
                >
                  <option value="">{t.import.notMapped}</option>
                  {table.headers.map((name, index) => (
                    <option key={index} value={index}>
                      {isLikelyPersonalDataColumn(name) ? `${name} (${t.import.personalColumn})` : name}
                    </option>
                  ))}
                </Select>
                {detected && (
                  <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">
                    <IconCheck size={12} />
                    {t.common.detected}
                  </Badge>
                )}
              </div>
              <div className="min-w-0 text-xs text-slate-600">
                {personal ? (
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <IconEyeOff size={14} />
                    {t.import.previewMasked}
                  </span>
                ) : samples.length > 0 ? (
                  <span className="block truncate font-mono" title={samples.join(' · ')}>
                    {samples.join(' · ')}
                  </span>
                ) : (
                  <span className="text-slate-400">{t.common.none}</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {duplicates.size > 0 && (
        <div className="border-t border-slate-200 p-3">
          <Notice tone="danger">{t.import.duplicateColumns}</Notice>
        </div>
      )}
    </div>
  );
}

/** First rows of the file: unmapped columns are greyed out, probable personal data is masked. */
export function PreviewTable<F extends string>({ file, labels }: { file: LoadedFile<F, unknown>; labels: Record<F, { label: string }> }) {
  const { t } = useI18n();
  const { table } = file.source;
  const fieldOfColumn = new Map<number, F>();
  for (const [field, column] of Object.entries(file.mapping) as Array<[F, number | undefined]>) {
    if (column !== undefined) fieldOfColumn.set(column, field);
  }
  const rows = table.rows.slice(0, 5);
  return (
    <div>
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr>
              {table.headers.map((header, index) => {
                const field = fieldOfColumn.get(index);
                return (
                  <th key={index} className={cx('border-b border-slate-200 px-2.5 py-2 align-bottom font-semibold whitespace-nowrap', field ? 'bg-emerald-50 text-slate-900' : 'bg-slate-50 text-slate-400')}>
                    {field && <span className="mb-0.5 block text-[11px] font-medium text-emerald-800">{labels[field].label}</span>}
                    {header}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {table.headers.map((header, index) => {
                  const mapped = fieldOfColumn.has(index);
                  const masked = isLikelyPersonalDataColumn(header);
                  return (
                    <td key={index} className={cx('max-w-48 truncate border-b border-slate-100 px-2.5 py-1.5 font-mono whitespace-nowrap', mapped ? 'text-slate-800' : 'text-slate-400')}>
                      {masked ? <span className="font-sans text-slate-400 italic">{t.import.previewMasked}</span> : (row[index] ?? '')}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">{t.import.previewNote}</p>
    </div>
  );
}
