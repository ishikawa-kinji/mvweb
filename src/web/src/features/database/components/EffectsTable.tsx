import { Plus, Trash2 } from 'lucide-react';
import { useI18n } from '../../../i18n/I18nContext';
import { EFFECT_CODES, PARAM_LABELS } from '../constants';
import { useDatabase } from '../DatabaseContext';
import type { MVEffect } from '../types';
import { DbCard, dbInputCls, dbSelectCls } from './uiHelpers';

export function EffectsTable({
  effects,
  onChange,
  disabled = false,
}: {
  effects: MVEffect[];
  onChange: (next: MVEffect[]) => void;
  disabled?: boolean;
}) {
  const { t, locale } = useI18n();
  const { data } = useDatabase();

  const getDataOptions = (kind?: string): { id: number; label: string }[] => {
    switch (kind) {
      case 'state':
        return [
          { id: 0, label: `0: ${t('db.normalAttack')}` },
          ...(data?.['States.json'] ?? [])
            .filter((s): s is NonNullable<typeof s> => Boolean(s))
            .map((s) => ({ id: s.id, label: `${s.id}: ${s.name || '—'}` })),
        ];
      case 'param':
        return PARAM_LABELS[locale].map((label, id) => ({ id, label }));
      case 'skill':
        return (data?.['Skills.json'] ?? [])
          .filter((s): s is NonNullable<typeof s> => Boolean(s))
          .map((s) => ({ id: s.id, label: `${s.id}: ${s.name || '—'}` }));
      case 'commonEvent':
        return (data?.['CommonEvents.json'] ?? [])
          .filter((c): c is NonNullable<typeof c> => Boolean(c))
          .map((c) => ({ id: c.id, label: `${c.id}: ${c.name || '—'}` }));
      default:
        return [];
    }
  };

  const updateRow = (idx: number, patch: Partial<MVEffect>) => {
    const next = [...effects];
    next[idx] = { ...next[idx], ...patch };
    onChange(next);
  };

  return (
    <DbCard
      title={`${t('db.effects')} (${effects.length})`}
      action={
        !disabled && (
          <button
            type="button"
            onClick={() => onChange([...effects, { code: 11, dataId: 0, value1: 0, value2: 0 }])}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200 hover:border-indigo-500"
          >
            <Plus className="h-3 w-3" />
            {t('db.addRow')}
          </button>
        )
      }
    >
      {effects.length === 0 ? (
        <p className="text-xs text-slate-500">{t('db.noRows')}</p>
      ) : (
        <div className="space-y-2">
          {effects.map((ef, idx) => {
            const meta = EFFECT_CODES.find((c) => c.code === ef.code);
            const dataOpts = getDataOptions(meta?.dataKind);
            return (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 p-2 sm:grid-cols-[1.2fr_1.1fr_100px_90px_32px]"
              >
                <select
                  disabled={disabled}
                  value={ef.code}
                  onChange={(e) => updateRow(idx, { code: Number(e.target.value), dataId: 0, value1: 0, value2: 0 })}
                  className={dbSelectCls}
                >
                  {EFFECT_CODES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}: {c[locale]}
                    </option>
                  ))}
                  {!meta && <option value={ef.code}>{ef.code} (custom)</option>}
                </select>

                {dataOpts.length > 0 ? (
                  <select
                    disabled={disabled}
                    value={ef.dataId}
                    onChange={(e) => updateRow(idx, { dataId: Number(e.target.value) })}
                    className={dbSelectCls}
                  >
                    {dataOpts.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="flex items-center px-2 text-xs text-slate-500">—</div>
                )}

                <div className="flex items-center gap-1">
                  {meta?.value1Kind === 'percent' ? (
                    <>
                      <input
                        type="number"
                        step="1"
                        disabled={disabled}
                        value={Math.round(ef.value1 * 10000) / 100}
                        onChange={(e) => updateRow(idx, { value1: (Number(e.target.value) || 0) / 100 })}
                        className={`${dbInputCls} font-mono text-right`}
                      />
                      <span className="text-xs text-slate-500">%</span>
                    </>
                  ) : meta?.value1Kind === 'int' ? (
                    <input
                      type="number"
                      step="1"
                      disabled={disabled}
                      value={ef.value1}
                      onChange={(e) => updateRow(idx, { value1: Number(e.target.value) || 0 })}
                      className={`${dbInputCls} font-mono text-right`}
                    />
                  ) : (
                    <span className="px-2 text-xs text-slate-600">—</span>
                  )}
                </div>

                <div>
                  {meta?.value2Kind === 'int' ? (
                    <input
                      type="number"
                      step="1"
                      disabled={disabled}
                      value={ef.value2}
                      onChange={(e) => updateRow(idx, { value2: Number(e.target.value) || 0 })}
                      className={`${dbInputCls} font-mono text-right`}
                      placeholder="+"
                    />
                  ) : (
                    <span className="flex h-full items-center px-2 text-xs text-slate-600">—</span>
                  )}
                </div>

                {!disabled ? (
                  <button
                    type="button"
                    onClick={() => onChange(effects.filter((_, i) => i !== idx))}
                    className="flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-800 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <div />
                )}
              </div>
            );
          })}
        </div>
      )}
    </DbCard>
  );
}
