import { useState } from 'react';
import { Code2, Plus, Trash2 } from 'lucide-react';
import { useI18n } from '../../../i18n/I18nContext';
import { PARAM_LABELS } from '../constants';
import { useDatabase } from '../DatabaseContext';
import { createDefaultClass } from '../defaults';
import type { MVClass } from '../types';
import { EntryListPane } from '../components/EntryListPane';
import { TraitsTable } from '../components/TraitsTable';
import { NoteEditor } from '../components/NoteEditor';
import { RawJsonInspector } from '../components/RawJsonInspector';
import { DbCard, DbField, dbInputCls, dbSelectCls } from '../components/uiHelpers';

export function ClassesEditor() {
  const { t, locale } = useI18n();
  const { projectId, data, canEdit, updateFile } = useDatabase();
  const [selectedId, setSelectedId] = useState(1);
  const [rawOpen, setRawOpen] = useState(false);

  const list = data?.['Classes.json'] ?? [];
  const skills = data?.['Skills.json'] ?? [];
  const current = list[selectedId] ?? null;

  const patchCurrent = (patch: Partial<MVClass>) => {
    if (!current) return;
    const next = [...list];
    next[selectedId] = { ...current, ...patch };
    updateFile('Classes.json', next);
  };

  const applyLinearCurve = (paramIdx: number, lv1: number, lv99: number) => {
    if (!current) return;
    const nextParams = current.params.map((row) => [...row]);
    const row = nextParams[paramIdx] ?? Array.from({ length: 100 }, () => 0);
    for (let lv = 1; lv <= 99; lv++) {
      row[lv] = Math.round(lv1 + ((lv99 - lv1) * (lv - 1)) / 98);
    }
    nextParams[paramIdx] = row;
    patchCurrent({ params: nextParams });
  };

  const setLevelValue = (paramIdx: number, lv: number, val: number) => {
    if (!current) return;
    const nextParams = current.params.map((row) => [...row]);
    nextParams[paramIdx][lv] = val;
    patchCurrent({ params: nextParams });
  };

  return (
    <div className="flex flex-1 flex-col gap-4 lg:flex-row">
      <EntryListPane
        projectId={projectId}
        items={list}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onChangeList={(next) => updateFile('Classes.json', next)}
        createDefault={createDefaultClass}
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
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <DbField label={t('db.name')}>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={current.name}
                  onChange={(e) => patchCurrent({ name: e.target.value })}
                  className={dbInputCls}
                />
              </DbField>
              {['EXP Base', 'EXP Extra', 'EXP Accel A', 'EXP Accel B'].map((lbl, i) => (
                <DbField key={lbl} label={lbl}>
                  <input
                    type="number"
                    disabled={!canEdit}
                    value={current.expParams[i] ?? 0}
                    onChange={(e) => {
                      const nextExp = [...current.expParams] as [number, number, number, number];
                      nextExp[i] = Number(e.target.value) || 0;
                      patchCurrent({ expParams: nextExp });
                    }}
                    className={`${dbInputCls} font-mono`}
                  />
                </DbField>
              ))}
            </div>
          </DbCard>

          <DbCard title={t('db.paramCurves')}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[11px] text-slate-400">
                  <tr>
                    <th className="py-1.5 pr-3">Parameter</th>
                    <th className="px-1.5 py-1.5">Lv 1</th>
                    <th className="px-1.5 py-1.5">Lv 25</th>
                    <th className="px-1.5 py-1.5">Lv 50</th>
                    <th className="px-1.5 py-1.5">Lv 75</th>
                    <th className="px-1.5 py-1.5">Lv 99</th>
                    <th className="py-1.5 pl-2 text-right">{t('db.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {PARAM_LABELS[locale].map((label, pIdx) => {
                    const row = current.params[pIdx] ?? [];
                    return (
                      <tr key={pIdx}>
                        <td className="py-1.5 pr-3 font-medium text-slate-300">{label}</td>
                        {[1, 25, 50, 75, 99].map((lv) => (
                          <td key={lv} className="px-1.5 py-1.5">
                            <input
                              type="number"
                              disabled={!canEdit}
                              value={row[lv] ?? 0}
                              onChange={(e) => setLevelValue(pIdx, lv, Number(e.target.value) || 0)}
                              className="w-20 rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
                            />
                          </td>
                        ))}
                        <td className="py-1.5 pl-2 text-right">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => applyLinearCurve(pIdx, row[1] ?? 10, row[99] ?? 100)}
                              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[10px] text-slate-300 hover:border-indigo-500 hover:text-indigo-300"
                            >
                              {t('db.interpolateCurve')}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </DbCard>

          <DbCard
            title={`${t('db.learnings')} (${current.learnings.length})`}
            action={
              canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    patchCurrent({
                      learnings: [...current.learnings, { level: 1, skillId: 1, note: '' }],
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
            {current.learnings.length === 0 ? (
              <p className="text-xs text-slate-500">{t('db.noRows')}</p>
            ) : (
              <div className="space-y-2">
                {current.learnings.map((l, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 p-2 sm:grid-cols-[80px_1.2fr_1fr_32px]"
                  >
                    <input
                      type="number"
                      min={1}
                      max={99}
                      disabled={!canEdit}
                      value={l.level}
                      onChange={(e) => {
                        const next = [...current.learnings];
                        next[idx] = { ...l, level: Math.max(1, Number(e.target.value) || 1) };
                        patchCurrent({ learnings: next });
                      }}
                      className={`${dbInputCls} font-mono`}
                    />
                    <select
                      disabled={!canEdit}
                      value={l.skillId}
                      onChange={(e) => {
                        const next = [...current.learnings];
                        next[idx] = { ...l, skillId: Number(e.target.value) };
                        patchCurrent({ learnings: next });
                      }}
                      className={dbSelectCls}
                    >
                      {skills.filter(Boolean).map((s) => (
                        <option key={s!.id} value={s!.id}>
                          {s!.id}: {s!.name || '—'}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={l.note}
                      placeholder={t('db.note')}
                      onChange={(e) => {
                        const next = [...current.learnings];
                        next[idx] = { ...l, note: e.target.value };
                        patchCurrent({ learnings: next });
                      }}
                      className={`${dbInputCls} font-mono`}
                    />
                    {canEdit ? (
                      <button
                        type="button"
                        onClick={() =>
                          patchCurrent({ learnings: current.learnings.filter((_, i) => i !== idx) })
                        }
                        className="flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-800 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <div />
                    )}
                  </div>
                ))}
              </div>
            )}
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
              title={`Classes[${current.id}]`}
              value={current}
              canEdit={canEdit}
              onClose={() => setRawOpen(false)}
              onApply={(next) => {
                const arr = [...list];
                arr[selectedId] = next as MVClass;
                updateFile('Classes.json', arr);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
