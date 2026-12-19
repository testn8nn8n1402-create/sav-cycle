import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { readPreference, writePreference } from '../app/storage';
import { createFormatter, type Formatter, type Lang } from './format';
import { en } from './locales/en';
import { fr, type Messages } from './locales/fr';

const DICTIONARIES: Record<Lang, Messages> = { fr, en };

export interface I18n {
  lang: Lang;
  /** Messages of the current language. */
  t: Messages;
  /** Number, money and date formatting of the current language. */
  f: Formatter;
  setLang: (lang: Lang) => void;
}

const I18nContext = createContext<I18n | null>(null);

function initialLang(): Lang {
  const saved = readPreference('lang');
  if (saved === 'fr' || saved === 'en') return saved;
  const browser = typeof navigator === 'undefined' ? '' : navigator.language.toLowerCase();
  return browser.startsWith('en') ? 'en' : 'fr';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    writePreference('lang', next);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo<I18n>(() => ({ lang, t: DICTIONARIES[lang], f: createFormatter(lang), setLang }), [lang, setLang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside <I18nProvider>');
  return value;
}
