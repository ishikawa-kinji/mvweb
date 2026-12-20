import { useState } from 'react';
import { Modal } from '../../../components/Modal';
import { useI18n } from '../../../i18n/I18nContext';

export function RawJsonInspector({
  title,
  value,
  onApply,
  onClose,
  canEdit,
}: {
  title: string;
  value: unknown;
  onApply: (next: unknown) => void;
  onClose: () => void;
  canEdit: boolean;
}) {
  const { t } = useI18n();
  const [text, setText] = useState(() => JSON.stringify(value, null, 2));
  const [error, setError] = useState('');

  const handleApply = () => {
    try {
      const parsed = JSON.parse(text);
      setError('');
      onApply(parsed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <Modal title={`${t('db.rawJson')}: ${title}`} onClose={onClose} wide>
      <div className="space-y-3">
        {error && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}
        <textarea
          rows={18}
          readOnly={!canEdit}
          spellCheck={false}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError('');
          }}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-200 outline-none focus:border-indigo-500"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
          >
            {t('app.close')}
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={handleApply}
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
            >
              {t('picker.apply')}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
