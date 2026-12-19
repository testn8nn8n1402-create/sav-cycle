import { ROUTES } from '../app/router';
import { ButtonLink, Card } from '../components/ui';
import { useI18n } from '../i18n';

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <Card className="mx-auto mt-12 max-w-md p-8 text-center">
      <p className="text-sm font-semibold text-emerald-700">404</p>
      <h1 className="mt-2 text-xl font-semibold text-slate-900">{t.notFound.title}</h1>
      <div className="mt-6">
        <ButtonLink to={ROUTES.home} variant="primary">
          {t.notFound.back}
        </ButtonLink>
      </div>
    </Card>
  );
}
