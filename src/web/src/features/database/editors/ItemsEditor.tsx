import { useState } from 'react';
import { Code2 } from 'lucide-react';
import { IconPickerButton } from '../../../components/pickers/IconPicker';
import { useI18n } from '../../../i18n/I18nContext';
import { HIT_TYPES, ITEM_TYPES, OCCASIONS, SCOPES } from '../constants';
import { useDatabase } from '../DatabaseContext';
import { createDefaultItem } from '../defaults';
import type { MVItem } from '../types';
import { EntryListPane } from '../components/EntryListPane';
import { DamageSection } from '../components/DamageSection';
import { EffectsTable } from '../components/EffectsTable';
import { NoteEditor } from '../components/NoteEditor';
import { RawJsonInspector } from '../components/RawJsonInspector';
import { DbCard, DbField, dbInputCls, dbSelectCls } from '../components/uiHelpers';

export function ItemsEditor() {
  const { t, locale } = useI18n();
  const { projectId, data, canEdit, updateFile } = useDatabase();
  const [selectedId, setSelectedId] = useState(1);
  const [rawOpen, setRawOpen] = useState(false);

  const list = data?.['Items.json'] ?? [];
  const animations = data?.['Animations.json'] ?? [];
  const current = list[selectedId] ?? null;

  const patchCurrent = (patch: Partial<MVItem>) => {
    if (!current) return;
    const next = [...list];
    next[selectedId] = { ...current, ...patch };
    updateFile('Items.json', next);
  };

  return (
    <div className="flex flex-1 flex-col gap-4 lg:flex-row">
      <EntryListPane
        projectId={projectId}
        items={list}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onChangeList={(next) => updateFile('Items.json', next)}
        createDefault={createDefaultItem}
        canEdit={canEdit}
        showIcons
      />

      {!current ? (
        <div className="flex-1 rounded-xl border border-slate-800 bg-slate-900/40 p-8 text-sm text-slate-500">
          {t('db.selectEntry')}
        </div>
      ) : (
        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">
              <span className="mr-2 font-mono text-slate-500">
                #{String(current.id).padStart(4, '0')}
              </span>
              {current.name || '—'}
            </h2>
            <button
              type="button"
              onClick={() => setRawOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
            >
              <Code2 className="h-3.5 w-3.5" />
              {t('db.rawJson')}
            </button>
          </div>

          <DbCard title={t('db.general')}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <DbField label={t('db.name')} className="lg:col-span-2">
                <input
                  type="text"
                  disabled={!canEdit}
                  value={current.name}
                  onChange={(e) => patchCurrent({ name: e.target.value })}
                  className={dbInputCls}
                />
              </DbField>
              <DbField label={t('db.icon')}>
                <IconPickerButton
                  projectId={projectId}
                  value={current.iconIndex}
                  disabled={!canEdit}
                  onChange={(iconIndex) => patchCurrent({ iconIndex })}
                />
              </DbField>
              <DbField label={t('db.itemType')}>
                <select
                  disabled={!canEdit}
                  value={current.itypeId}
                  onChange={(e) => patchCurrent({ itypeId: Number(e.target.value) })}
                  className={dbSelectCls}
                >
                  {ITEM_TYPES[locale].slice(1).map((label, i) => (
                    <option key={i + 1} value={i + 1}>
                      {label}
                    </option>
                  ))}
                </select>
              </DbField>
              <DbField label={t('db.price')}>
                <input
                  type="number"
                  min={0}
                  disabled={!canEdit}
                  value={current.price}
                  onChange={(e) => patchCurrent({ price: Number(e.target.value) || 0 })}
                  className={`${dbInputCls} font-mono`}
                />
              </DbField>
            </div>

            <DbField label={t('db.description')} className="mt-3">
              <textarea
                rows={2}
                disabled={!canEdit}
                value={current.description}
                onChange={(e) => patchCurrent({ description: e.target.value })}
                className={dbInputCls}
              />
            </DbField>

            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <DbField label={t('db.scope')}>
                <select
                  disabled={!canEdit}
                  value={current.scope}
                  onChange={(e) => patchCurrent({ scope: Number(e.target.value) })}
                  className={dbSelectCls}
                >
                  {SCOPES[locale].map((label, i) => (
                    <option key={i} value={i}>
                      {label}
                    </option>
                  ))}
                </select>
              </DbField>
              <DbField label={t('db.occasion')}>
                <select
                  disabled={!canEdit}
                  value={current.occasion}
                  onChange={(e) => patchCurrent({ occasion: Number(e.target.value) })}
                  className={dbSelectCls}
                >
                  {OCCASIONS[locale].map((label, i) => (
                    <option key={i} value={i}>
                      {label}
                    </option>
                  ))}
                </select>
              </DbField>
              <DbField label={t('db.hitType')}>
                <select
                  disabled={!canEdit}
                  value={current.hitType}
                  onChange={(e) => patchCurrent({ hitType: Number(e.target.value) })}
                  className={dbSelectCls}
                >
                  {HIT_TYPES[locale].map((label, i) => (
                    <option key={i} value={i}>
                      {label}
                    </option>
                  ))}
                </select>
              </DbField>
              <DbField label={t('db.animation')}>
                <select
                  disabled={!canEdit}
                  value={current.animationId}
                  onChange={(e) => patchCurrent({ animationId: Number(e.target.value) })}
                  className={dbSelectCls}
                >
                  <option value={-1}>{t('db.normalAttack')}</option>
                  <option value={0}>({t('app.none')})</option>
                  {animations.filter(Boolean).map((a) => (
                    <option key={a!.id} value={a!.id}>
                      {a!.id}: {a!.name || '—'}
                    </option>
                  ))}
                </select>
              </DbField>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
              <DbField label={t('db.speed')}>
                <input
                  type="number"
                  disabled={!canEdit}
                  value={current.speed}
                  onChange={(e) => patchCurrent({ speed: Number(e.target.value) || 0 })}
                  className={`${dbInputCls} font-mono`}
                />
              </DbField>
              <DbField label={t('db.successRate')}>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!canEdit}
                  value={current.successRate}
                  onChange={(e) => patchCurrent({ successRate: Number(e.target.value) || 0 })}
                  className={`${dbInputCls} font-mono`}
                />
              </DbField>
              <DbField label={t('db.repeats')}>
                <input
                  type="number"
                  min={1}
                  disabled={!canEdit}
                  value={current.repeats}
                  onChange={(e) => patchCurrent({ repeats: Math.max(1, Number(e.target.value) || 1) })}
                  className={`${dbInputCls} font-mono`}
                />
              </DbField>
              <DbField label={t('db.tpGain')}>
                <input
                  type="number"
                  disabled={!canEdit}
                  value={current.tpGain}
                  onChange={(e) => patchCurrent({ tpGain: Number(e.target.value) || 0 })}
                  className={`${dbInputCls} font-mono`}
                />
              </DbField>
              <div className="flex items-end pb-1.5">
                <label className="inline-flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={current.consumable}
                    onChange={(e) => patchCurrent({ consumable: e.target.checked })}
                    className="h-3.5 w-3.5 accent-indigo-500"
                  />
                  {t('db.consumable')}
                </label>
              </div>
            </div>
          </DbCard>

          <DamageSection
            damage={current.damage}
            disabled={!canEdit}
            onChange={(damage) => patchCurrent({ damage })}
          />

          <EffectsTable
            effects={current.effects}
            disabled={!canEdit}
            onChange={(effects) => patchCurrent({ effects })}
          />

          <NoteEditor
            value={current.note}
            disabled={!canEdit}
            onChange={(note) => patchCurrent({ note })}
          />

          {rawOpen && (
            <RawJsonInspector
              title={`Items[${current.id}]`}
              value={current}
              canEdit={canEdit}
              onClose={() => setRawOpen(false)}
              onApply={(next) => {
                const arr = [...list];
                arr[selectedId] = next as MVItem;
                updateFile('Items.json', arr);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
