import { useI18n } from '../../../i18n/I18nContext';
import { DbCard } from './uiHelpers';

export function NoteEditor({
  value,
  onChange,
  disabled = false,
  rows = 5,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  rows?: number;
}) {
  const { t } = useI18n();
  const lines = value ? value.split('\n').length : 0;

  return (
    <DbCard
      title={t('db.note')}
      action={<span className="font-mono text-[10px] text-slate-500">{lines} L · {value.length} B</span>}
    >
      <textarea
        rows={rows}
        disabled={disabled}
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="<Notetag:value>"
        className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 font-mono text-xs leading-relaxed text-slate-200 outline-none focus:border-indigo-500 disabled:opacity-60"
      />
    </DbCard>
  );
}
