import { useI18n } from '../../../i18n/I18nContext';
import { DAMAGE_TYPES } from '../constants';
import { useDatabase } from '../DatabaseContext';
import type { MVDamage } from '../types';
import { DbCard, DbField, dbInputCls, dbSelectCls } from './uiHelpers';

export function DamageSection({
  damage,
  onChange,
  disabled = false,
}: {
  damage: MVDamage;
  onChange: (next: MVDamage) => void;
  disabled?: boolean;
}) {
  const { t, locale } = useI18n();
  const { data } = useDatabase();
  const elements = data?.['System.json']?.elements ?? [];

  return (
    <DbCard title={t('db.damage')}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <DbField label={t('db.damageType')}>
          <select
            disabled={disabled}
            value={damage.type}
            onChange={(e) => onChange({ ...damage, type: Number(e.target.value) })}
            className={dbSelectCls}
          >
            {DAMAGE_TYPES[locale].map((label, id) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </DbField>

        <DbField label={t('db.element')}>
          <select
            disabled={disabled}
            value={damage.elementId}
            onChange={(e) => onChange({ ...damage, elementId: Number(e.target.value) })}
            className={dbSelectCls}
          >
            <option value={-1}>{t('db.normalAttack')}</option>
            <option value={0}>{t('app.none')}</option>
            {elements.slice(1).map((name, i) => (
              <option key={i + 1} value={i + 1}>
                {i + 1}: {name || '—'}
              </option>
            ))}
          </select>
        </DbField>

        <DbField label={t('db.formula')} className="lg:col-span-2">
          <input
            type="text"
            disabled={disabled}
            value={damage.formula}
            onChange={(e) => onChange({ ...damage, formula: e.target.value })}
            className={`${dbInputCls} font-mono`}
            placeholder="a.atk * 4 - b.def * 2"
          />
        </DbField>

        <DbField label={t('db.variance')}>
          <input
            type="number"
            min={0}
            max={100}
            disabled={disabled}
            value={damage.variance}
            onChange={(e) => onChange({ ...damage, variance: Number(e.target.value) || 0 })}
            className={`${dbInputCls} font-mono`}
          />
        </DbField>
      </div>
      <label className="mt-3 inline-flex items-center gap-2 text-xs text-slate-300">
        <input
          type="checkbox"
          disabled={disabled}
          checked={damage.critical}
          onChange={(e) => onChange({ ...damage, critical: e.target.checked })}
          className="h-3.5 w-3.5 accent-indigo-500"
        />
        {t('db.critical')}
      </label>
    </DbCard>
  );
}
