import {createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode} from 'react';
import {formatCount, formatMoney} from '../domain/format';
import {canonicalizeLocaleParams, interpolate, resolveLocale, type Locale} from '../domain/locale';
import en from '../i18n/en';
import pl from '../i18n/pl';

type TranslationKey = keyof typeof pl;
type TranslationParams = Record<string, string | number>;
type I18nValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: TranslationKey, params?: TranslationParams) => string;
  money: (minor: number, currency: string) => string;
  count: (value: number) => string;
};

const catalogs = {pl, en} as const;
const I18nContext = createContext<I18nValue | null>(null);

function readStoredLocale(): string | null {
  try { return window.localStorage.getItem('salesbeyond:locale'); }
  catch { return null; }
}

function readUrlLocale(): string | null {
  return new URLSearchParams(window.location.search).get('lang');
}

function writeCanonicalUrl(locale: Locale): void {
  const url = new URL(window.location.href);
  const search = canonicalizeLocaleParams(url.search, locale);
  if (search !== url.search) window.history.replaceState(window.history.state, '', `${url.pathname}${search}${url.hash}`);
}

function currentLocale(): Locale {
  const urlLocale = readUrlLocale();
  return urlLocale !== null ? resolveLocale(urlLocale, null) : resolveLocale(null, readStoredLocale());
}

function initialLocale(override?: Locale): Locale {
  if (override !== undefined) return override === 'en' ? 'en' : 'pl';
  return currentLocale();
}

export function I18nProvider({children, initialLocale: override}: {children: ReactNode; initialLocale?: Locale}) {
  const [locale, setLocaleState] = useState<Locale>(() => initialLocale(override));

  const persist = useCallback((next: Locale) => {
    document.documentElement.lang = next;
    document.title = catalogs[next].pageTitle;
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (description) description.content = catalogs[next].pageDescription;
    try { window.localStorage.setItem('salesbeyond:locale', next); } catch { /* storage can be unavailable */ }
  }, []);

  const setLocale = useCallback((next: Locale) => {
    const safeLocale: Locale = next === 'en' ? 'en' : 'pl';
    setLocaleState(safeLocale);
    persist(safeLocale);
    writeCanonicalUrl(safeLocale);
  }, [persist]);

  useEffect(() => {
    persist(locale);
    writeCanonicalUrl(locale);
    const onPopState = () => {
      const next = currentLocale();
      setLocaleState(next);
      persist(next);
      writeCanonicalUrl(next);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [locale, persist]);

  const value = useMemo<I18nValue>(() => ({
    locale,
    setLocale,
    t: (key, params) => interpolate(catalogs[locale][key], params),
    money: (minor, currency) => formatMoney(locale, minor, currency),
    count: value => formatCount(locale, value),
  }), [locale, setLocale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used within I18nProvider');
  return value;
}
