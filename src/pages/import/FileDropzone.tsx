import { useRef, useState, type DragEvent } from 'react';
import type { FileSource } from '../../app/files';
import { ENCODING_LABELS, formatBytes, readCsvFile, type ReadFileError } from '../../app/read-file';
import { IconFile, IconUpload } from '../../components/icons';
import { Button, Notice, cx } from '../../components/ui';
import { useI18n } from '../../i18n';

interface FileDropzoneProps {
  title: string;
  hint: string;
  source: FileSource | null;
  onLoaded: (source: FileSource) => void;
  onRemove: () => void;
}

/** Drop zone / file picker. The file is read by the browser only (File API), never uploaded. */
export function FileDropzone({ title, hint, source, onLoaded, onRemove }: FileDropzoneProps) {
  const { t, f } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<ReadFileError | null>(null);

  const load = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    setError(null);
    const result = await readCsvFile(file);
    setReading(false);
    if (result.ok) onLoaded(result.source);
    else setError(result.error);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    void load(event.dataTransfer.files[0]);
  };

  const picker = (
    <input
      ref={inputRef}
      type="file"
      accept=".csv,.txt,.tsv,text/csv,text/plain"
      className="sr-only"
      tabIndex={-1}
      aria-hidden="true"
      onChange={(event) => {
        void load(event.target.files?.[0]);
        event.target.value = '';
      }}
    />
  );

  if (source) {
    const { table } = source;
    const delimiter = (t.import.delimiterNames as Record<string, string>)[table.delimiter] ?? table.delimiter;
    return (
      <div className="flex h-full flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
            <IconFile size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{title}</p>
            <p className="truncate font-medium text-slate-900" title={source.fileName}>
              {source.fileName}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              {t.import.fileInfo(table.rows.length, table.headers.length, delimiter, ENCODING_LABELS[source.encoding])} ·{' '}
              {formatBytes(source.size, f.locale)}
            </p>
          </div>
        </div>
        {table.warnings.length > 0 && (
          <Notice tone="warning">
            <ul className="list-disc pl-4">
              {table.warnings.map((warning) => (
                <li key={warning.code}>{t.import.warnings[warning.code]}</li>
              ))}
            </ul>
          </Notice>
        )}
        {error && <Notice tone="danger">{t.import.errors[error]}</Notice>}
        <div className="mt-auto flex gap-2">
          <Button size="sm" onClick={() => inputRef.current?.click()} disabled={reading}>
            {reading ? t.import.reading : t.import.replace}
          </Button>
          <Button size="sm" variant="ghost" onClick={onRemove}>
            {t.import.remove}
          </Button>
        </div>
        {picker}
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-3">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cx(
          'flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors',
          dragging ? 'border-emerald-600 bg-emerald-50' : 'border-slate-300 bg-white',
        )}
      >
        <span className="flex size-11 items-center justify-center rounded-full bg-navy-50 text-navy-700">
          <IconUpload size={22} />
        </span>
        <p className="font-semibold text-slate-900">{title}</p>
        <p className="text-sm text-slate-600">{hint}</p>
        <p className="mt-2 text-sm text-slate-600">
          {t.import.drop} {t.import.or}
        </p>
        <Button variant="primary" size="sm" onClick={() => inputRef.current?.click()} disabled={reading}>
          {reading ? t.import.reading : t.import.choose}
        </Button>
        {picker}
      </div>
      {error && <Notice tone="danger">{t.import.errors[error]}</Notice>}
    </div>
  );
}
