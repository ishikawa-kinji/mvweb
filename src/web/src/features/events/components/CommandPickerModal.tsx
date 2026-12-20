import { useMemo, useState } from 'react';
import { Modal } from '../../../components/Modal';
import { useI18n } from '../../../i18n/I18nContext';
import { CATEGORY_META, COMMAND_CATALOG, type CommandCategory } from '../catalog';

export function CommandPickerModal({
  onSelect,
  onClose,
}: {
  onSelect: (code: number) => void;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const [search, setSearch] = useState('');
  const [onlyImplemented, setOnlyImplemented] = useState(true);

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<CommandCategory, typeof COMMAND_CATALOG>();
    for (const cmd of COMMAND_CATALOG) {
      if (onlyImplemented && !cmd.implemented) continue;
      if (
        q &&
        !cmd.de.toLowerCase().includes(q) &&
        !cmd.en.toLowerCase().includes(q) &&
        !String(cmd.code).includes(q)
      ) {
        continue;
      }
      const list = map.get(cmd.category) ?? [];
      list.push(cmd);
      map.set(cmd.category, list);
    }
    return Array.from(map.entries());
  }, [search, onlyImplemented]);

  return (
    <Modal title={t('events.addCommandTitle')} onClose={onClose} wide>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <input
            type="text"
            autoFocus
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('picker.searchPlaceholder')}
            className="w-64 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500"
          />
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={onlyImplemented}
              onChange={(e) => setOnlyImplemented(e.target.checked)}
              className="accent-indigo-500"
            />
            {t('events.onlyImplemented')}
          </label>
        </div>

        <div className="max-h-[420px] space-y-4 overflow-y-auto pr-1">
          {grouped.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">{t('picker.empty')}</div>
          ) : (
            grouped.map(([cat, cmds]) => {
              const meta = CATEGORY_META[cat];
              return (
                <div key={cat}>
                  <div className="mb-1.5 flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${meta.accent}`} />
                    <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                      {meta[locale]}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 md:grid-cols-3">
                    {cmds.map((cmd) => (
                      <button
                        key={cmd.code}
                        type="button"
                        onClick={() => onSelect(cmd.code)}
                        className={`flex items-center justify-between gap-2 rounded-lg border border-l-4 border-slate-800 bg-slate-950 px-2.5 py-2 text-left text-xs transition hover:border-indigo-500 ${meta.border} ${
                          cmd.implemented ? 'text-slate-100' : 'text-slate-500 opacity-75'
                        }`}
                      >
                        <span className="truncate font-medium">{cmd[locale]}</span>
                        <span className="shrink-0 font-mono text-[10px] text-slate-500">
                          {cmd.implemented ? cmd.code : 'soon'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
}
