import { useEffect, useState, type ReactNode } from 'react';
import { Link, navigate, ROUTES, usePathname } from '../app/router';
import { useAppState } from '../app/state';
import { useI18n } from '../i18n';
import { IconArrowLeft, IconChecklist, IconDashboard, IconList, IconLock, IconMenu, IconRefresh, IconShield, IconSliders, IconUpload, IconX } from './icons';
import { LanguageSwitch } from './LanguageSwitch';
import { Logo } from './Logo';
import { cx } from './ui';

const NAV = [
  { to: ROUTES.import, key: 'import', Icon: IconUpload },
  { to: ROUTES.dashboard, key: 'dashboard', Icon: IconDashboard },
  { to: ROUTES.orders, key: 'orders', Icon: IconList },
  { to: ROUTES.controls, key: 'controls', Icon: IconChecklist },
  { to: ROUTES.simulator, key: 'simulator', Icon: IconSliders },
  { to: ROUTES.privacy, key: 'privacy', Icon: IconShield },
] as const;

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useI18n();
  const path = usePathname();
  const { state, dispatch } = useAppState();
  const reviewCount = state.result?.orders.filter((order) => order.status === 'review').length ?? 0;

  const startOver = () => {
    dispatch({ type: 'reset' });
    onNavigate?.();
    navigate(ROUTES.import);
  };

  return (
    <div className="flex h-full flex-col gap-6 px-4 py-5">
      <Link to={ROUTES.home} className="rounded-md px-2 focus-visible:outline-2 focus-visible:outline-emerald-500" onClick={onNavigate}>
        <Logo inverse />
      </Link>

      <nav aria-label={t.nav.mainNav} className="flex flex-col gap-1">
        {NAV.map(({ to, key, Icon }) => {
          const active = path === to || (to === ROUTES.import && path === '/app');
          return (
            <Link
              key={to}
              to={to}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={cx(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-emerald-500',
                active ? 'bg-white/12 text-white' : 'text-navy-100 hover:bg-white/6 hover:text-white',
              )}
            >
              <Icon size={18} className={active ? 'text-emerald-400' : 'text-navy-300'} />
              <span className="flex-1">{t.nav[key]}</span>
              {key === 'controls' && reviewCount > 0 && (
                <span className="rounded-full bg-amber-400/90 px-1.5 text-xs font-semibold text-navy-950 tabular-nums" title={`${reviewCount} · ${t.status.review}`}>
                  {reviewCount}
                  <span className="sr-only"> · {t.status.review}</span>
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-4">
        {state.demo && (
          <p className="rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-100">{t.dashboard.demoBanner}</p>
        )}
        <button
          type="button"
          onClick={startOver}
          className="flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-sm font-medium text-white hover:bg-white/8 focus-visible:outline-2 focus-visible:outline-emerald-500"
        >
          <IconRefresh size={16} className="text-navy-200" />
          {t.nav.newAnalysis}
        </button>
        <p className="flex items-center gap-2 px-1 text-xs text-navy-200">
          <IconLock size={14} />
          {t.common.inMemoryOnly}
        </p>
        <div className="flex items-center justify-between gap-2 px-1">
          <Link to={ROUTES.home} onClick={onNavigate} className="inline-flex items-center gap-1.5 text-xs text-navy-200 hover:text-white">
            <IconArrowLeft size={14} />
            {t.nav.backToSite}
          </Link>
          <LanguageSwitch inverse />
        </div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const path = usePathname();

  useEffect(() => setMenuOpen(false), [path]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      <a href="#main" className="sr-only z-50 rounded bg-white px-3 py-2 text-sm focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        {t.nav.skipToContent}
      </a>

      <aside className="hidden w-64 shrink-0 bg-navy-950 lg:block">
        <div className="sticky top-0 h-screen overflow-y-auto">
          <SidebarContent />
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between bg-navy-950 px-4 py-3 lg:hidden">
        <Link to={ROUTES.home}>
          <Logo inverse />
        </Link>
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label={t.nav.openMenu}
          aria-expanded={menuOpen}
          className="rounded-md p-2 text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-emerald-500"
        >
          <IconMenu size={22} />
        </button>
      </header>

      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/50" onClick={() => setMenuOpen(false)} aria-hidden="true" />
          <div className="relative h-full w-72 max-w-[85vw] bg-navy-950 shadow-xl" role="dialog" aria-modal="true" aria-label={t.nav.mainNav}>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label={t.nav.closeMenu}
              className="absolute top-4 right-3 rounded-md p-1.5 text-navy-200 hover:bg-white/10 hover:text-white"
            >
              <IconX size={20} />
            </button>
            <SidebarContent onNavigate={() => setMenuOpen(false)} />
          </div>
        </div>
      )}

      <main id="main" tabIndex={-1} className="min-w-0 flex-1 outline-none">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</div>
      </main>
    </div>
  );
}
