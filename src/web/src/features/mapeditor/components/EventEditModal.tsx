import { useState } from 'react';
import { Modal } from '../../../components/Modal';
import { useI18n } from '../../../i18n/I18nContext';
import { EventPageEditor } from '../../events/components/EventPageEditor';
import type { EventReferenceData, MVMapEvent } from '../../events/types';

export function EventEditModal({
  event,
  refs,
  canEdit,
  onSave,
  onClose,
}: {
  event: MVMapEvent;
  refs: EventReferenceData;
  canEdit: boolean;
  onSave: (next: MVMapEvent) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<MVMapEvent>(() => JSON.parse(JSON.stringify(event)) as MVMapEvent);

  return (
    <Modal title={`${draft.name} (#${String(draft.id).padStart(3, '0')})`} onClose={onClose} wide>
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_70px_70px_1fr]">
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">{t('db.name')}</label>
            <input
              type="text"
              disabled={!canEdit}
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">X</label>
            <input
              type="number"
              min={0}
              disabled={!canEdit}
              value={draft.x}
              onChange={(e) => setDraft({ ...draft, x: Number(e.target.value) || 0 })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Y</label>
            <input
              type="number"
              min={0}
              disabled={!canEdit}
              value={draft.y}
              onChange={(e) => setDraft({ ...draft, y: Number(e.target.value) || 0 })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">{t('db.note')}</label>
            <input
              type="text"
              disabled={!canEdit}
              value={draft.note}
              onChange={(e) => setDraft({ ...draft, note: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
            />
          </div>
        </div>

        <EventPageEditor
          event={draft}
          refs={refs}
          canEdit={canEdit}
          onChangeEvent={setDraft}
        />

        <div className="flex justify-end gap-2 border-t border-slate-800 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
          >
            {t('app.cancel')}
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => onSave(draft)}
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
            >
              {t('app.save')}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
