import { useState } from 'react';
import { Code2 } from 'lucide-react';
import { IconPickerButton } from '../../../components/pickers/IconPicker';
import { useI18n } from '../../../i18n/I18nContext';
import { PARAM_LABELS } from '../constants';
import { useDatabase } from '../DatabaseContext';
import { createDefaultWeapon } from '../defaults';
import type { MVWeapon } from '../types';
import { EntryListPane } from '../components/EntryListPane';
import { TraitsTable } from '../components/TraitsTable';
import { NoteEditor } from '../components/NoteEditor';
import { RawJsonInspector } from '../components/RawJsonInspector';
import { DbCard, DbField, dbInputCls, dbSelectCls } from '../components/uiHelpers';

export function WeaponsEditor() {
  const { t, locale } = useI18n();
  const { projectId, data, canEdit, updateFile } = useDatabase();
  const [selectedId, setSelectedId] = useState(1);
  const [rawOpen, setRawOpen] = useState(false);

  const list = data?.['Weapons.json'] ?? [];
  const weaponTypes = data?.['System.json']?.weaponTypes ?? [];
  const animations = data?.['Animations.json'] ?? [];
  const current = list[selectedId] ?? null;

  const patchCurrent = (patch: Partial<MVWeapon>) => {
    if (!current) return;
    const next = [...list];
    next[selectedId] = { ...current, ...patch };
    updateFile('Weapons.json', next);
  };

  return (
    <div className="flex flex-1 flex-col gap-4 lg:flex-row">
      <EntryListPane
        projectId={projectId}
        items={list}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onChangeList={(next) => updateFile('Weapons.json', next)}
        createDefault={createDefaultWeapon}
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
              <DbField label={t('db.weaponType')}>
                <select
                  disabled={!canEdit}
                  value={current.wtypeId}
                  onChange={(e) => patchCurrent({ wtypeId: Number(e.target.value) })}
                  className={dbSelectCls}
                >
                  <option value={0}>({t('app.none')})</option>
                  {weaponTypes.slice(1).map((name, i) => (
                    <option key={i + 1} value={i + 1}>
                      {i + 1}: {name || '—'}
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

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_240px]">
              <DbField label={t('db.description')}>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={current.description}
                  onChange={(e) => patchCurrent({ description: e.target.value })}
                  className={dbInputCls}
                />
              </DbField>
              <DbField label={t('db.animation')}>
                <select
                  disabled={!canEdit}
                  value={current.animationId}
                  onChange={(e) => patchCurrent({ animationId: Number(e.target.value) })}
                  className={dbSelectCls}
                >
                  <option value={0}>({t('app.none')})</option>
                  {animations.filter(Boolean).map((a) => (
                    <option key={a!.id} value={a!.id}>
                      {a!.id}: {a!.name || '—'}
                    </option>
                  ))}
                </select>
              </DbField>
            </div>
          </DbCard>

          <DbCard title={t('db.paramChanges')}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
              {PARAM_LABELS[locale].map((label, i) => (
                <DbField key={i} label={label}>
                  <input
                    type="number"
                    disabled={!canEdit}
                    value={current.params[i] ?? 0}
                    onChange={(e) => {
                      const nextParams = [...current.params];
                      nextParams[i] = Number(e.target.value) || 0;
                      patchCurrent({ params: nextParams });
                    }}
                    className={`${dbInputCls} font-mono`}
                  />
                </DbField>
              ))}
            </div>
          </DbCard>

          <TraitsTable
            traits={current.traits}
            disabled={!canEdit}
            onChange={(traits) => patchCurrent({ traits })}
          />

          <NoteEditor
            value={current.note}
            disabled={!canEdit}
            onChange={(note) => patchCurrent({ note })}
          />

          {rawOpen && (
            <RawJsonInspector
              title={`Weapons[${current.id}]`}
              value={current}
              canEdit={canEdit}
              onClose={() => setRawOpen(false)}
              onApply={(next) => {
                const arr = [...list];
                arr[selectedId] = next as MVWeapon;
                updateFile('Weapons.json', arr);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
