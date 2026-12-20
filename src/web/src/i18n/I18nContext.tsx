import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { de, type TranslationDict } from './de';
import { en } from './en';

export type Locale = 'de' | 'en';

const STORAGE_KEY = 'mvweb.locale';
const dicts: Record<Locale, TranslationDict> = { de, en };

type Params = Record<string, string | number>;

function detectInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'de' || saved === 'en') return saved;
  } catch {
    // ignore storage errors
  }
  const nav = navigator.language?.toLowerCase() ?? '';
  return nav.startsWith('de') ? 'de' : 'en';
}

function interpolate(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    params[key] !== undefined ? String(params[key]) : `{${key}}`,
  );
}

interface I18nContextValue {
  locale: Locale;
  setLocale: (l: Locale) => void;
  dict: TranslationDict;
  t: (path: string, params?: Params) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(detectInitialLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      // ignore storage errors
    }
  }, [locale]);

  const value = useMemo<I18nContextValue>(() => {
    const dict = dicts[locale];
    const t = (path: string, params?: Params): string => {
      const parts = path.split('.');
      let cur: unknown = dict;
      for (const p of parts) {
        if (cur && typeof cur === 'object' && p in cur) {
          cur = (cur as Record<string, unknown>)[p];
        } else {
          return path;
        }
      }
      return typeof cur === 'string' ? interpolate(cur, params) : path;
    };
    return { locale, setLocale: setLocaleState, dict, t };
  }, [locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
