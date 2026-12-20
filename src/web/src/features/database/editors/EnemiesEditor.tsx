import { useState } from 'react';
import { Code2, Plus, Trash2 } from 'lucide-react';
import { BattlerPickerButton } from '../../../components/pickers/BattlerPicker';
import { useI18n } from '../../../i18n/I18nContext';
import { DROP_KINDS, ENEMY_CONDITION_TYPES, PARAM_LABELS } from '../constants';
import { useDatabase } from '../DatabaseContext';
import { createDefaultEnemy } from '../defaults';
import type { MVEnemy } from '../types';
import { EntryListPane } from '../components/EntryListPane';
import { TraitsTable } from '../components/TraitsTable';
import { NoteEditor } from '../components/NoteEditor';
import { RawJsonInspector } from '../components/RawJsonInspector';
import { DbCard, DbField, dbInputCls, dbSelectCls } from '../components/uiHelpers';

export function EnemiesEditor() {
  const { t, locale } = useI18n();
  const { projectId, data, canEdit, updateFile } = useDatabase();
  const [selectedId, setSelectedId] = useState(1);
  const [rawOpen, setRawOpen] = useState(false);

  const list = data?.['Enemies.json'] ?? [];
  const skills = data?.['Skills.json'] ?? [];
  const items = data?.['Items.json'] ?? [];
  const weapons = data?.['Weapons.json'] ?? [];
  const armors = data?.['Armors.json'] ?? [];
  const isSideView = Boolean(data?.['System.json']?.optSideView);
  const battlerCategory = isSideView ? 'sv_enemies' : 'enemies';
  const current = list[selectedId] ?? null;

  const patchCurrent = (patch: Partial<MVEnemy>) => {
    if (!current) return;
    const next = [...list];
    next[selectedId] = { ...current, ...patch };
    updateFile('Enemies.json', next);
  };

  return (
    <div className="flex flex-1 flex-col gap-4 lg:flex-row">
      <EntryListPane
        projectId={projectId}
        items={list}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onChangeList={(next) => updateFile('Enemies.json', next)}
        createDefault={createDefaultEnemy}
        canEdit={canEdit}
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
            <div className="flex flex-col gap-4 sm:flex-row">
              <div>
                <div className="mb-1 text-[11px] font-medium text-slate-400">
                  {t('db.enemyBattler')} ({battlerCategory})
                </div>
                <BattlerPickerButton
                  projectId={projectId}
                  category={battlerCategory}
                  name={current.battlerName}
                  hue={current.battlerHue}
                  showHue
                  size={112}
                  disabled={!canEdit}
                  onChange={(battlerName, battlerHue) => patchCurrent({ battlerName, battlerHue })}
                />
              </div>
              <div className="flex-1 space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <DbField label={t('db.name')}>
                    <input type="text" disabled={!canEdit} value={current.name} onChange={(e) => patchCurrent({ name: e.target.value })} className={dbInputCls} />
                  </DbField>
                  <DbField label="EXP">
                    <input type="number" min={0} disabled={!canEdit} value={current.exp} onChange={(e) => patchCurrent({ exp: Number(e.target.value) || 0 })} className={`${dbInputCls} font-mono`} />
                  </DbField>
                  <DbField label="Gold">
                    <input type="number" min={0} disabled={!canEdit} value={current.gold} onChange={(e) => patchCurrent({ gold: Number(e.target.value) || 0 })} className={`${dbInputCls} font-mono`} />
                  </DbField>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {PARAM_LABELS[locale].map((label, i) => (
                    <DbField key={i} label={label}>
                      <input
                        type="number"
                        disabled={!canEdit}
                        value={current.params[i] ?? 0}
                        onChange={(e) => {
                          const next = [...current.params];
                          next[i] = Number(e.target.value) || 0;
                          patchCurrent({ params: next });
                        }}
                        className={`${dbInputCls} font-mono`}
                      />
                    </DbField>
                  ))}
                </div>
              </div>
            </div>
          </DbCard>

          <DbCard title={t('db.dropItems')}>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {current.dropItems.map((drop, i) => {
                const pool = drop.kind === 1 ? items : drop.kind === 2 ? weapons : drop.kind === 3 ? armors : [];
                return (
                  <div key={i} className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                    <DbField label={`Drop #${i + 1}`}>
                      <select
                        disabled={!canEdit}
                        value={drop.kind}
                        onChange={(e) => {
                          const next = [...current.dropItems];
                          next[i] = { ...drop, kind: Number(e.target.value), dataId: 1 };
                          patchCurrent({ dropItems: next });
                        }}
                        className={dbSelectCls}
                      >
                        {DROP_KINDS[locale].map((l, k) => <option key={k} value={k}>{l}</option>)}
                      </select>
                    </DbField>
                    {drop.kind > 0 && (
                      <>
                        <select
                          disabled={!canEdit}
                          value={drop.dataId}
                          onChange={(e) => {
                            const next = [...current.dropItems];
                            next[i] = { ...drop, dataId: Number(e.target.value) };
                            patchCurrent({ dropItems: next });
                          }}
                          className={dbSelectCls}
                        >
                          {pool.filter(Boolean).map((entry) => (
                            <option key={entry!.id} value={entry!.id}>{entry!.id}: {entry!.name || '—'}</option>
                          ))}
                        </select>
                        <div className="flex items-center gap-2 text-xs text-slate-400">
                          <span>1 /</span>
                          <input
                            type="number"
                            min={1}
                            disabled={!canEdit}
                            value={drop.denominator}
                            onChange={(e) => {
                              const next = [...current.dropItems];
                              next[i] = { ...drop, denominator: Math.max(1, Number(e.target.value) || 1) };
                              patchCurrent({ dropItems: next });
                            }}
                            className={`${dbInputCls} w-20 font-mono`}
                          />
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </DbCard>

          <DbCard
            title={`${t('db.actionPatterns')} (${current.actions.length})`}
            action={
              canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    patchCurrent({
                      actions: [...current.actions, { skillId: 1, rating: 5, conditionType: 0, conditionParam1: 0, conditionParam2: 0 }],
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200 hover:border-indigo-500"
                >
                  <Plus className="h-3 w-3" />
                  {t('db.addRow')}
                </button>
              )
            }
          >
            <div className="space-y-2">
              {current.actions.map((act, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 p-2 sm:grid-cols-[1.3fr_70px_1fr_80px_80px_32px]"
                >
                  <select
                    disabled={!canEdit}
                    value={act.skillId}
                    onChange={(e) => {
                      const next = [...current.actions];
                      next[idx] = { ...act, skillId: Number(e.target.value) };
                      patchCurrent({ actions: next });
                    }}
                    className={dbSelectCls}
                  >
                    {skills.filter(Boolean).map((s) => (
                      <option key={s!.id} value={s!.id}>{s!.id}: {s!.name || '—'}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={9}
                    disabled={!canEdit}
                    value={act.rating}
                    title="Rating (1-9)"
                    onChange={(e) => {
                      const next = [...current.actions];
                      next[idx] = { ...act, rating: Math.max(1, Math.min(9, Number(e.target.value) || 1)) };
                      patchCurrent({ actions: next });
                    }}
                    className={`${dbInputCls} font-mono`}
                  />
                  <select
                    disabled={!canEdit}
                    value={act.conditionType}
                    onChange={(e) => {
                      const next = [...current.actions];
                      next[idx] = { ...act, conditionType: Number(e.target.value) };
                      patchCurrent({ actions: next });
                    }}
                    className={dbSelectCls}
                  >
                    {ENEMY_CONDITION_TYPES[locale].map((l, k) => <option key={k} value={k}>{l}</option>)}
                  </select>
                  <input
                    type="number"
                    disabled={!canEdit}
                    value={act.conditionParam1}
                    onChange={(e) => {
                      const next = [...current.actions];
                      next[idx] = { ...act, conditionParam1: Number(e.target.value) || 0 };
                      patchCurrent({ actions: next });
                    }}
                    className={`${dbInputCls} font-mono`}
                  />
                  <input
                    type="number"
                    disabled={!canEdit}
                    value={act.conditionParam2}
                    onChange={(e) => {
                      const next = [...current.actions];
                      next[idx] = { ...act, conditionParam2: Number(e.target.value) || 0 };
                      patchCurrent({ actions: next });
                    }}
                    className={`${dbInputCls} font-mono`}
                  />
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() => patchCurrent({ actions: current.actions.filter((_, i) => i !== idx) })}
                      className="flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-800 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : <div />}
                </div>
              ))}
            </div>
          </DbCard>

          <TraitsTable traits={current.traits} disabled={!canEdit} onChange={(traits) => patchCurrent({ traits })} />
          <NoteEditor value={current.note} disabled={!canEdit} onChange={(note) => patchCurrent({ note })} />

          {rawOpen && (
            <RawJsonInspector
              title={`Enemies[${current.id}]`}
              value={current}
              canEdit={canEdit}
              onClose={() => setRawOpen(false)}
              onApply={(next) => {
                const arr = [...list];
                arr[selectedId] = next as MVEnemy;
                updateFile('Enemies.json', arr);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
