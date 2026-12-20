import { useState } from 'react';
import { Code2 } from 'lucide-react';
import { IconPickerButton } from '../../../components/pickers/IconPicker';
import { useI18n } from '../../../i18n/I18nContext';
import { AUTO_REMOVAL_TIMINGS, RESTRICTIONS, STATE_MOTIONS, STATE_OVERLAYS } from '../constants';
import { useDatabase } from '../DatabaseContext';
import { createDefaultState } from '../defaults';
import type { MVState } from '../types';
import { EntryListPane } from '../components/EntryListPane';
import { TraitsTable } from '../components/TraitsTable';
import { NoteEditor } from '../components/NoteEditor';
import { RawJsonInspector } from '../components/RawJsonInspector';
import { DbCard, DbField, dbInputCls, dbSelectCls } from '../components/uiHelpers';

export function StatesEditor() {
  const { t, locale } = useI18n();
  const { projectId, data, canEdit, updateFile } = useDatabase();
  const [selectedId, setSelectedId] = useState(1);
  const [rawOpen, setRawOpen] = useState(false);

  const list = data?.['States.json'] ?? [];
  const current = list[selectedId] ?? null;

  const patchCurrent = (patch: Partial<MVState>) => {
    if (!current) return;
    const next = [...list];
    next[selectedId] = { ...current, ...patch };
    updateFile('States.json', next);
  };

  return (
    <div className="flex flex-1 flex-col gap-4 lg:flex-row">
      <EntryListPane
        projectId={projectId}
        items={list}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onChangeList={(next) => updateFile('States.json', next)}
        createDefault={createDefaultState}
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
              <span className="mr-2 font-mono text-slate-500">#{String(current.id).padStart(4, '0')}</span>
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
                <input type="text" disabled={!canEdit} value={current.name} onChange={(e) => patchCurrent({ name: e.target.value })} className={dbInputCls} />
              </DbField>
              <DbField label={t('db.icon')}>
                <IconPickerButton projectId={projectId} value={current.iconIndex} disabled={!canEdit} onChange={(iconIndex) => patchCurrent({ iconIndex })} />
              </DbField>
              <DbField label={t('db.restriction')}>
                <select disabled={!canEdit} value={current.restriction} onChange={(e) => patchCurrent({ restriction: Number(e.target.value) })} className={dbSelectCls}>
                  {RESTRICTIONS[locale].map((l, i) => <option key={i} value={i}>{l}</option>)}
                </select>
              </DbField>
              <DbField label={t('db.priority')}>
                <input type="number" min={0} max={100} disabled={!canEdit} value={current.priority} onChange={(e) => patchCurrent({ priority: Number(e.target.value) || 0 })} className={`${dbInputCls} font-mono`} />
              </DbField>
              <DbField label="SV Motion">
                <select disabled={!canEdit} value={current.motion} onChange={(e) => patchCurrent({ motion: Number(e.target.value) })} className={dbSelectCls}>
                  {STATE_MOTIONS[locale].map((l, i) => <option key={i} value={i}>{l}</option>)}
                </select>
              </DbField>
            </div>
            <div className="mt-3 max-w-xs">
              <DbField label="SV Overlay">
                <select disabled={!canEdit} value={current.overlay} onChange={(e) => patchCurrent({ overlay: Number(e.target.value) })} className={dbSelectCls}>
                  {STATE_OVERLAYS[locale].map((l, i) => <option key={i} value={i}>{l}</option>)}
                </select>
              </DbField>
            </div>
          </DbCard>

          <DbCard title={t('db.removalConditions')}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <DbField label="Auto-Removal">
                <select disabled={!canEdit} value={current.autoRemovalTiming} onChange={(e) => patchCurrent({ autoRemovalTiming: Number(e.target.value) })} className={dbSelectCls}>
                  {AUTO_REMOVAL_TIMINGS[locale].map((l, i) => <option key={i} value={i}>{l}</option>)}
                </select>
              </DbField>
              <DbField label="Min Turns">
                <input type="number" min={0} disabled={!canEdit} value={current.minTurns} onChange={(e) => patchCurrent({ minTurns: Number(e.target.value) || 0 })} className={`${dbInputCls} font-mono`} />
              </DbField>
              <DbField label="Max Turns">
                <input type="number" min={0} disabled={!canEdit} value={current.maxTurns} onChange={(e) => patchCurrent({ maxTurns: Number(e.target.value) || 0 })} className={`${dbInputCls} font-mono`} />
              </DbField>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input type="checkbox" disabled={!canEdit} checked={current.removeAtBattleEnd} onChange={(e) => patchCurrent({ removeAtBattleEnd: e.target.checked })} className="h-3.5 w-3.5 accent-indigo-500" />
                Remove at Battle End
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input type="checkbox" disabled={!canEdit} checked={current.removeByRestriction} onChange={(e) => patchCurrent({ removeByRestriction: e.target.checked })} className="h-3.5 w-3.5 accent-indigo-500" />
                Remove by Restriction
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input type="checkbox" disabled={!canEdit} checked={current.removeByDamage} onChange={(e) => patchCurrent({ removeByDamage: e.target.checked })} className="h-3.5 w-3.5 accent-indigo-500" />
                Remove by Damage ({current.chanceByDamage}%)
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input type="checkbox" disabled={!canEdit} checked={current.removeByWalking} onChange={(e) => patchCurrent({ removeByWalking: e.target.checked })} className="h-3.5 w-3.5 accent-indigo-500" />
                Remove by Walking ({current.stepsToRemove})
              </label>
            </div>
          </DbCard>

          <DbCard title={t('db.messages')}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <DbField label="Actor inflicted (message1)">
                <input type="text" disabled={!canEdit} value={current.message1} onChange={(e) => patchCurrent({ message1: e.target.value })} className={dbInputCls} />
              </DbField>
              <DbField label="Enemy inflicted (message2)">
                <input type="text" disabled={!canEdit} value={current.message2} onChange={(e) => patchCurrent({ message2: e.target.value })} className={dbInputCls} />
              </DbField>
              <DbField label="Persists (message3)">
                <input type="text" disabled={!canEdit} value={current.message3} onChange={(e) => patchCurrent({ message3: e.target.value })} className={dbInputCls} />
              </DbField>
              <DbField label="Removed (message4)">
                <input type="text" disabled={!canEdit} value={current.message4} onChange={(e) => patchCurrent({ message4: e.target.value })} className={dbInputCls} />
              </DbField>
            </div>
          </DbCard>

          <TraitsTable traits={current.traits} disabled={!canEdit} onChange={(traits) => patchCurrent({ traits })} />
          <NoteEditor value={current.note} disabled={!canEdit} onChange={(note) => patchCurrent({ note })} />

          {rawOpen && (
            <RawJsonInspector
              title={`States[${current.id}]`}
              value={current}
              canEdit={canEdit}
              onClose={() => setRawOpen(false)}
              onApply={(next) => {
                const arr = [...list];
                arr[selectedId] = next as MVState;
                updateFile('States.json', arr);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
