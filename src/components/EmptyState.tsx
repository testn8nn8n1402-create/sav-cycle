import { ROUTES } from '../app/router';
import { useLoadDemo } from '../app/useDemo';
import { useI18n } from '../i18n';
import { IconPlay, IconUpload } from './icons';
import { Button, ButtonLink, Card } from './ui';

/** Shown by the result pages before any analysis: import files or load the demo. */
export function EmptyState() {
  const { t } = useI18n();
  const demo = useLoadDemo();
  return (
    <Card className="mx-auto max-w-xl p-8 text-center">
      <h2 className="text-lg font-semibold text-slate-900">{t.dashboard.emptyTitle}</h2>
      <p className="mt-2 text-slate-600">{t.dashboard.emptyText}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <ButtonLink to={ROUTES.import} variant="primary">
          <IconUpload size={16} />
          {t.nav.import}
        </ButtonLink>
        <Button onClick={demo.load} disabled={demo.loading}>
          <IconPlay size={16} />
          {t.import.demoLoad}
        </Button>
      </div>
    </Card>
  );
}
