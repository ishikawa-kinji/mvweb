import { Plus, Trash2 } from 'lucide-react';
import { useI18n } from '../../../i18n/I18nContext';
import {
  COLLAPSE_TYPES,
  PARAM_LABELS,
  PARTY_ABILITIES,
  SLOT_TYPES,
  SPARAM_LABELS,
  SPECIAL_FLAGS,
  TRAIT_CODES,
  XPARAM_LABELS,
} from '../constants';
import { useDatabase } from '../DatabaseContext';
import type { MVTrait } from '../types';
import { DbCard, dbInputCls, dbSelectCls } from './uiHelpers';

export function TraitsTable({
  traits,
  onChange,
  disabled = false,
}: {
  traits: MVTrait[];
  onChange: (next: MVTrait[]) => void;
  disabled?: boolean;
}) {
  const { t, locale } = useI18n();
  const { data } = useDatabase();
  const sys = data?.['System.json'];

  const getDataOptions = (kind?: string): { id: number; label: string }[] => {
    switch (kind) {
      case 'element':
        return (sys?.elements ?? []).slice(1).map((n, i) => ({ id: i + 1, label: `${i + 1}: ${n || '—'}` }));
      case 'skillType':
        return (sys?.skillTypes ?? []).slice(1).map((n, i) => ({ id: i + 1, label: `${i + 1}: ${n || '—'}` }));
      case 'weaponType':
        return (sys?.weaponTypes ?? []).slice(1).map((n, i) => ({ id: i + 1, label: `${i + 1}: ${n || '—'}` }));
      case 'armorType':
        return (sys?.armorTypes ?? []).slice(1).map((n, i) => ({ id: i + 1, label: `${i + 1}: ${n || '—'}` }));
      case 'equipType':
        return (sys?.equipTypes ?? []).slice(1).map((n, i) => ({ id: i + 1, label: `${i + 1}: ${n || '—'}` }));
      case 'state':
        return (data?.['States.json'] ?? [])
          .filter((s): s is NonNullable<typeof s> => Boolean(s))
          .map((s) => ({ id: s.id, label: `${s.id}: ${s.name || '—'}` }));
      case 'skill':
        return (data?.['Skills.json'] ?? [])
          .filter((s): s is NonNullable<typeof s> => Boolean(s))
          .map((s) => ({ id: s.id, label: `${s.id}: ${s.name || '—'}` }));
      case 'param':
        return PARAM_LABELS[locale].map((label, id) => ({ id, label }));
      case 'xparam':
        return XPARAM_LABELS[locale].map((label, id) => ({ id, label }));
      case 'sparam':
        return SPARAM_LABELS[locale].map((label, id) => ({ id, label }));
      case 'slotType':
        return SLOT_TYPES[locale].map((label, id) => ({ id, label }));
      case 'specialFlag':
        return SPECIAL_FLAGS[locale].map((label, id) => ({ id, label }));
      case 'collapseType':
        return COLLAPSE_TYPES[locale].map((label, id) => ({ id, label }));
      case 'partyAbility':
        return PARTY_ABILITIES[locale].map((label, id) => ({ id, label }));
      default:
        return [];
    }
  };

  const updateRow = (idx: number, patch: Partial<MVTrait>) => {
    const next = [...traits];
    next[idx] = { ...next[idx], ...patch };
    onChange(next);
  };

  return (
    <DbCard
      title={`${t('db.traits')} (${traits.length})`}
      action={
        !disabled && (
          <button
            type="button"
            onClick={() => onChange([...traits, { code: 11, dataId: 1, value: 1 }])}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200 hover:border-indigo-500"
          >
            <Plus className="h-3 w-3" />
            {t('db.addRow')}
          </button>
        )
      }
    >
      {traits.length === 0 ? (
        <p className="text-xs text-slate-500">{t('db.noRows')}</p>
      ) : (
        <div className="space-y-2">
          {traits.map((tr, idx) => {
            const meta = TRAIT_CODES.find((c) => c.code === tr.code);
            const dataOpts = getDataOptions(meta?.dataKind);
            const isPercent = meta?.valueKind === 'percent';
            const isInt = meta?.valueKind === 'int';

            return (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 p-2 sm:grid-cols-[1.2fr_1.2fr_110px_32px]"
              >
                <select
                  disabled={disabled}
                  value={tr.code}
                  onChange={(e) => {
                    const nextCode = Number(e.target.value);
                    const nextMeta = TRAIT_CODES.find((c) => c.code === nextCode);
                    const nextDataId = nextMeta?.dataKind === 'element' || nextMeta?.dataKind === 'state' || nextMeta?.dataKind === 'skill' || nextMeta?.dataKind === 'skillType' || nextMeta?.dataKind === 'weaponType' || nextMeta?.dataKind === 'armorType' || nextMeta?.dataKind === 'equipType' ? 1 : 0;
                    const nextVal = nextMeta?.valueKind === 'percent' ? (nextCode === 22 || nextCode === 32 || nextCode === 61 ? 0 : 1) : 0;
                    updateRow(idx, { code: nextCode, dataId: nextDataId, value: nextVal });
                  }}
                  className={dbSelectCls}
                >
                  {TRAIT_CODES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}: {c[locale]}
                    </option>
                  ))}
                  {!meta && <option value={tr.code}>{tr.code} (custom)</option>}
                </select>

                {dataOpts.length > 0 ? (
                  <select
                    disabled={disabled}
                    value={tr.dataId}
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
                  {isPercent ? (
                    <>
                      <input
                        type="number"
                        step="1"
                        disabled={disabled}
                        value={Math.round(tr.value * 10000) / 100}
                        onChange={(e) => updateRow(idx, { value: (Number(e.target.value) || 0) / 100 })}
                        className={`${dbInputCls} font-mono text-right`}
                      />
                      <span className="text-xs text-slate-500">%</span>
                    </>
                  ) : isInt ? (
                    <input
                      type="number"
                      step="1"
                      disabled={disabled}
                      value={tr.value}
                      onChange={(e) => updateRow(idx, { value: Number(e.target.value) || 0 })}
                      className={`${dbInputCls} font-mono text-right`}
                    />
                  ) : (
                    <span className="px-2 text-xs text-slate-600">—</span>
                  )}
                </div>

                {!disabled ? (
                  <button
                    type="button"
                    onClick={() => onChange(traits.filter((_, i) => i !== idx))}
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
