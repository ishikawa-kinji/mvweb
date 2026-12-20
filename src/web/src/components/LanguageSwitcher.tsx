import { Globe } from 'lucide-react';
import { useI18n, type Locale } from '../i18n/I18nContext';

export function LanguageSwitcher() {
  const { locale, setLocale } = useI18n();

  const toggle = (next: Locale) => {
    setLocale(next);
  };

  return (
    <div className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-xs">
      <Globe className="ml-1.5 h-3.5 w-3.5 text-slate-400" />
      <button
        type="button"
        onClick={() => toggle('de')}
        className={`rounded-md px-2 py-1 font-medium transition ${
          locale === 'de'
            ? 'bg-indigo-600 text-white'
            : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        DE
      </button>
      <button
        type="button"
        onClick={() => toggle('en')}
        className={`rounded-md px-2 py-1 font-medium transition ${
          locale === 'en'
            ? 'bg-indigo-600 text-white'
            : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        EN
      </button>
    </div>
  );
}
