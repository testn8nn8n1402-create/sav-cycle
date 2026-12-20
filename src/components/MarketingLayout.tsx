import { useEffect, type ReactNode } from 'react';
import { LANDING_SECTIONS, Link, ROUTES, SkipLink } from '../app/router';
import { useI18n } from '../i18n';
import { LanguageSwitch } from './LanguageSwitch';
import { Logo } from './Logo';
import { buttonClass } from './ui';

export function MarketingLayout({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const anchors = [
    { href: `#${LANDING_SECTIONS.how}`, label: t.landing.navHow },
    { href: `#${LANDING_SECTIONS.calculator}`, label: t.landing.navDemo },
    { href: `#${LANDING_SECTIONS.privacy}`, label: t.landing.navPrivacy },
    { href: `#${LANDING_SECTIONS.pricing}`, label: t.landing.navPricing },
    { href: `#${LANDING_SECTIONS.faq}`, label: t.landing.navFaq },
  ];
  // A section named in the address on arrival (#faq) exists only once React has drawn the page.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, []);
  return (
    <div className="min-h-screen bg-white">
      <SkipLink label={t.nav.skipToContent} />
      <header className="sticky top-0 z-30 border-b border-white/10 bg-navy-950/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to={ROUTES.home} className="rounded-md focus-visible:outline-2 focus-visible:outline-emerald-500">
            <Logo inverse />
          </Link>
          <nav aria-label={t.nav.mainNav} className="hidden items-center gap-6 lg:flex">
            {anchors.map((anchor) => (
              <a key={anchor.href} href={anchor.href} className="text-sm text-navy-100 hover:text-white">
                {anchor.label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <LanguageSwitch inverse />
            <Link to={ROUTES.import} className={buttonClass('inverse', 'sm', 'max-sm:hidden')}>
              {t.landing.ctaAnalyze}
            </Link>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="outline-none">
        {children}
      </main>
      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-slate-600 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <Logo />
          </div>
          <p className="max-w-2xl">{t.landing.footer}</p>
          <nav className="flex gap-4" aria-label={t.nav.footerNav}>
            <Link to={ROUTES.import} className="hover:text-slate-900">
              {t.nav.import}
            </Link>
            <Link to={ROUTES.privacy} className="hover:text-slate-900">
              {t.nav.privacy}
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
