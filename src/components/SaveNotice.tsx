import { useEffect } from 'react';
import { dismissSaveProblem, useSaveProblem } from '../app/download';
import { useI18n } from '../i18n';
import { IconAlert, IconX } from './icons';

const SHOWN_FOR_MS = 10_000;

/** Says why the last export was not saved (it happens only in the page opened in Claude). */
export function SaveNotice() {
  const { t } = useI18n();
  const problem = useSaveProblem();

  useEffect(() => {
    if (!problem) return;
    const timer = setTimeout(dismissSaveProblem, SHOWN_FOR_MS);
    return () => clearTimeout(timer);
  }, [problem]);

  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-center sm:inset-x-auto sm:right-6 sm:bottom-6">
      {problem && (
        <div className="pointer-events-auto flex max-w-md items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 shadow-lg">
          <IconAlert size={18} className="mt-0.5 shrink-0 text-amber-700" />
          <p className="min-w-0 flex-1 leading-relaxed">{t.save[problem]}</p>
          <button
            type="button"
            onClick={dismissSaveProblem}
            aria-label={t.common.close}
            className="-m-1 shrink-0 rounded-md p-1 text-amber-800 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-emerald-500"
          >
            <IconX size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
