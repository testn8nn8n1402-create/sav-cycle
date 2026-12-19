import { lazy, Suspense, useEffect } from 'react';
import { ROUTES, usePathname } from './app/router';
import { AppShell } from './components/AppShell';
import { MarketingLayout } from './components/MarketingLayout';
import { useI18n } from './i18n';
import { ControlsPage } from './pages/ControlsPage';
import { ImportPage } from './pages/ImportPage';
import { LandingPage } from './pages/LandingPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OrdersPage } from './pages/OrdersPage';
import { PrivacyPage } from './pages/PrivacyPage';

// Pages with charts load Recharts on demand, so the landing page and the import stay light.
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })));
const SimulatorPage = lazy(() => import('./pages/SimulatorPage').then((module) => ({ default: module.SimulatorPage })));

const APP_PAGES: Record<string, { page: React.ComponentType; title: (t: ReturnType<typeof useI18n>['t']) => string }> = {
  '/app': { page: ImportPage, title: (t) => t.nav.import },
  [ROUTES.import]: { page: ImportPage, title: (t) => t.nav.import },
  [ROUTES.dashboard]: { page: DashboardPage, title: (t) => t.nav.dashboard },
  [ROUTES.orders]: { page: OrdersPage, title: (t) => t.nav.orders },
  [ROUTES.controls]: { page: ControlsPage, title: (t) => t.nav.controls },
  [ROUTES.simulator]: { page: SimulatorPage, title: (t) => t.nav.simulator },
  [ROUTES.privacy]: { page: PrivacyPage, title: (t) => t.nav.privacy },
};

export function App() {
  const path = usePathname();
  const { t } = useI18n();
  const entry = APP_PAGES[path];

  useEffect(() => {
    document.title = path === ROUTES.home ? `${t.common.appName} — ${t.landing.title}` : `${entry ? entry.title(t) : t.notFound.title} · ${t.common.appName}`;
  }, [path, entry, t]);

  if (path === ROUTES.home) {
    return (
      <MarketingLayout>
        <LandingPage />
      </MarketingLayout>
    );
  }
  const Page = entry?.page ?? NotFoundPage;
  return (
    <AppShell>
      <Suspense fallback={<p className="py-12 text-center text-sm text-slate-500">…</p>}>
        <Page />
      </Suspense>
    </AppShell>
  );
}
