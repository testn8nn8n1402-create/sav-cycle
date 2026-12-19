import { LANGS } from '../i18n/format';
import { useI18n } from '../i18n';
import { IconGlobe } from './icons';
import { cx } from './ui';

/** FR / EN switch. Each option is labelled in its own language. */
export function LanguageSwitch({ inverse = false }: { inverse?: boolean }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div role="group" aria-label={t.lang.label} className="inline-flex items-center gap-1">
      <IconGlobe size={16} className={inverse ? 'text-navy-200' : 'text-slate-500'} />
      {LANGS.map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={lang === code}
          title={t.lang[code]}
          onClick={() => setLang(code)}
          className={cx(
            'rounded px-1.5 py-0.5 text-xs font-semibold uppercase focus-visible:outline-2 focus-visible:outline-emerald-500',
            lang === code
              ? inverse ? 'bg-white/15 text-white' : 'bg-slate-200 text-slate-900'
              : inverse ? 'text-navy-200 hover:text-white' : 'text-slate-500 hover:text-slate-900',
          )}
        >
          {code}
        </button>
      ))}
    </div>
  );
}
