import { useState } from 'react';
import { Code2 } from 'lucide-react';
import { IconPickerButton } from '../../../components/pickers/IconPicker';
import { useI18n } from '../../../i18n/I18nContext';
import { PARAM_LABELS } from '../constants';
import { useDatabase } from '../DatabaseContext';
import { createDefaultArmor } from '../defaults';
import type { MVArmor } from '../types';
import { EntryListPane } from '../components/EntryListPane';
import { TraitsTable } from '../components/TraitsTable';
import { NoteEditor } from '../components/NoteEditor';
import { RawJsonInspector } from '../components/RawJsonInspector';
import { DbCard, DbField, dbInputCls, dbSelectCls } from '../components/uiHelpers';

export function ArmorsEditor() {
  const { t, locale } = useI18n();
  const { projectId, data, canEdit, updateFile } = useDatabase();
  const [selectedId, setSelectedId] = useState(1);
  const [rawOpen, setRawOpen] = useState(false);

  const list = data?.['Armors.json'] ?? [];
  const armorTypes = data?.['System.json']?.armorTypes ?? [];
  const equipTypes = data?.['System.json']?.equipTypes ?? [];
  const current = list[selectedId] ?? null;

  const patchCurrent = (patch: Partial<MVArmor>) => {
    if (!current) return;
    const next = [...list];
    next[selectedId] = { ...current, ...patch };
    updateFile('Armors.json', next);
  };

  return (
    <div className="flex flex-1 flex-col gap-4 lg:flex-row">
      <EntryListPane
        projectId={projectId}
        items={list}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onChangeList={(next) => updateFile('Armors.json', next)}
        createDefault={createDefaultArmor}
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
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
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
              <DbField label={t('db.armorType')}>
                <select
                  disabled={!canEdit}
                  value={current.atypeId}
                  onChange={(e) => patchCurrent({ atypeId: Number(e.target.value) })}
                  className={dbSelectCls}
                >
                  <option value={0}>({t('app.none')})</option>
                  {armorTypes.slice(1).map((name, i) => (
                    <option key={i + 1} value={i + 1}>
                      {i + 1}: {name || '—'}
                    </option>
                  ))}
                </select>
              </DbField>
              <DbField label={t('db.equipType')}>
                <select
                  disabled={!canEdit}
                  value={current.etypeId}
                  onChange={(e) => patchCurrent({ etypeId: Number(e.target.value) })}
                  className={dbSelectCls}
                >
                  {equipTypes.slice(1).map((name, i) => (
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

            <DbField label={t('db.description')} className="mt-3">
              <textarea
                rows={2}
                disabled={!canEdit}
                value={current.description}
                onChange={(e) => patchCurrent({ description: e.target.value })}
                className={dbInputCls}
              />
            </DbField>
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
              title={`Armors[${current.id}]`}
              value={current}
              canEdit={canEdit}
              onClose={() => setRawOpen(false)}
              onApply={(next) => {
                const arr = [...list];
                arr[selectedId] = next as MVArmor;
                updateFile('Armors.json', arr);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
