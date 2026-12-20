import { useState } from 'react';
import { Copy, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { Modal } from '../../../components/Modal';
import { IconPreview } from '../../../components/pickers/IconPicker';
import { useI18n } from '../../../i18n/I18nContext';
import type { MVBaseRecord } from '../types';

export function EntryListPane<T extends MVBaseRecord>({
  projectId,
  items,
  selectedId,
  onSelect,
  onChangeList,
  createDefault,
  canEdit,
  showIcons = false,
}: {
  projectId: string;
  items: (T | null)[];
  selectedId: number;
  onSelect: (id: number) => void;
  onChangeList: (next: (T | null)[]) => void;
  createDefault: (id: number) => T;
  canEdit: boolean;
  showIcons?: boolean;
}) {
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const [maxModalOpen, setMaxModalOpen] = useState(false);

  const visibleEntries = items
    .map((entry, idx) => ({ entry, idx }))
    .filter(({ entry, idx }) => {
      if (idx === 0 || !entry) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        String(entry.id).padStart(4, '0').includes(q) ||
        String(entry.id).includes(q) ||
        (entry.name || '').toLowerCase().includes(q)
      );
    });

  const handleNew = () => {
    const nextId = items.length < 1 ? 1 : items.length;
    const next = items.length < 1 ? [null] : [...items];
    next[nextId] = createDefault(nextId);
    onChangeList(next);
    onSelect(nextId);
  };

  const handleDuplicate = () => {
    const current = items[selectedId];
    if (!current) return;
    const nextId = items.length < 1 ? 1 : items.length;
    const clone = JSON.parse(JSON.stringify(current)) as T;
    clone.id = nextId;
    const next = [...items, clone];
    onChangeList(next);
    onSelect(nextId);
  };

  const handleDelete = () => {
    const current = items[selectedId];
    if (!current) return;
    const isLast = selectedId === items.length - 1 && items.length > 2;
    const confirmMsg = isLast
      ? t('db.confirmDeleteLast', { id: selectedId })
      : t('db.confirmClearEntry', { id: selectedId });
    if (!window.confirm(confirmMsg)) return;

    if (isLast) {
      const next = items.slice(0, -1);
      onChangeList(next);
      onSelect(Math.max(1, next.length - 1));
    } else {
      const next = [...items];
      next[selectedId] = createDefault(selectedId);
      onChangeList(next);
    }
  };

  const currentMax = Math.max(0, items.length - 1);

  return (
    <div className="flex w-full shrink-0 flex-col rounded-xl border border-slate-800 bg-slate-900/70 lg:w-64">
      <div className="space-y-2 border-b border-slate-800 p-2.5">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('db.searchEntries')}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500"
        />
        {canEdit && (
          <div className="grid grid-cols-4 gap-1">
            <button
              type="button"
              onClick={handleNew}
              title={t('db.actionNew')}
              className="flex items-center justify-center rounded-md border border-slate-700 bg-slate-950 p-1.5 text-slate-200 hover:border-indigo-500 hover:text-indigo-300"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleDuplicate}
              disabled={!items[selectedId]}
              title={t('db.actionDuplicate')}
              className="flex items-center justify-center rounded-md border border-slate-700 bg-slate-950 p-1.5 text-slate-200 hover:border-indigo-500 hover:text-indigo-300 disabled:opacity-40"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={!items[selectedId]}
              title={t('db.actionDelete')}
              className="flex items-center justify-center rounded-md border border-slate-700 bg-slate-950 p-1.5 text-slate-200 hover:border-rose-500 hover:text-rose-300 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setMaxModalOpen(true)}
              title={t('db.actionChangeMax')}
              className="flex items-center justify-center rounded-md border border-slate-700 bg-slate-950 p-1.5 text-slate-200 hover:border-amber-500 hover:text-amber-300"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      <div className="max-h-[60vh] flex-1 overflow-y-auto p-1.5 lg:max-h-[68vh]">
        {visibleEntries.length === 0 ? (
          <div className="p-4 text-center text-xs text-slate-500">{t('picker.empty')}</div>
        ) : (
          visibleEntries.map(({ entry, idx }) => {
            if (!entry) return null;
            const active = idx === selectedId;
            const iconIdx = showIcons && typeof entry.iconIndex === 'number' ? entry.iconIndex : 0;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onSelect(idx)}
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                  active
                    ? 'bg-indigo-600/25 font-medium text-white ring-1 ring-indigo-500/40'
                    : 'text-slate-300 hover:bg-slate-800/80'
                }`}
              >
                <span className="shrink-0 font-mono text-[10px] text-slate-500">
                  {String(idx).padStart(4, '0')}
                </span>
                {showIcons && (
                  <IconPreview projectId={projectId} iconIndex={iconIdx} size={18} />
                )}
                <span className="truncate">{entry.name || '—'}</span>
              </button>
            );
          })
        )}
      </div>

      <div className="border-t border-slate-800 px-3 py-1.5 text-[10px] text-slate-500">
        {t('db.maxCountLabel', { count: currentMax })}
      </div>

      {maxModalOpen && (
        <ChangeMaxModal
          currentMax={currentMax}
          onClose={() => setMaxModalOpen(false)}
          onApply={(nextMax) => {
            const next = items.length === 0 ? [null] : [...items];
            next[0] = null;
            if (nextMax + 1 > next.length) {
              for (let i = next.length; i <= nextMax; i++) {
                next.push(createDefault(i));
              }
            } else if (nextMax + 1 < next.length) {
              if (!window.confirm(t('db.confirmShrinkMax', { from: currentMax, to: nextMax }))) {
                return;
              }
              next.length = nextMax + 1;
            }
            onChangeList(next);
            if (selectedId > nextMax) onSelect(Math.max(1, nextMax));
            setMaxModalOpen(false);
          }}
        />
      )}
    </div>
  );
}

function ChangeMaxModal({
  currentMax,
  onClose,
  onApply,
}: {
  currentMax: number;
  onClose: () => void;
  onApply: (nextMax: number) => void;
}) {
  const { t } = useI18n();
  const [val, setVal] = useState(String(currentMax));

  return (
    <Modal title={t('db.actionChangeMax')} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-xs text-slate-400">{t('db.changeMaxHint')}</p>
        <input
          type="number"
          min={1}
          max={2000}
          value={val}
          onChange={(e) => setVal(e.target.value)}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100 outline-none focus:border-indigo-500"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
          >
            {t('app.cancel')}
          </button>
          <button
            type="button"
            onClick={() => onApply(Math.max(1, Math.min(2000, Number(val) || 1)))}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
          >
            {t('picker.apply')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
