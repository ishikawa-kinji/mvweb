import { useState } from 'react';
import { Code2, Plus, Trash2 } from 'lucide-react';
import { ImagePickerButton } from '../../../components/pickers/ImagePicker';
import { AudioPickerButton } from '../../../components/pickers/AudioPicker';
import { useI18n } from '../../../i18n/I18nContext';
import { ANIM_POSITIONS, FLASH_SCOPES } from '../constants';
import { useDatabase } from '../DatabaseContext';
import { createDefaultAnimation } from '../defaults';
import type { MVAnimation } from '../types';
import { EntryListPane } from '../components/EntryListPane';
import { RawJsonInspector } from '../components/RawJsonInspector';
import { DbCard, DbField, dbInputCls, dbSelectCls } from '../components/uiHelpers';

export function AnimationsEditor() {
  const { t, locale } = useI18n();
  const { projectId, data, canEdit, updateFile } = useDatabase();
  const [selectedId, setSelectedId] = useState(1);
  const [rawOpen, setRawOpen] = useState(false);

  const list = data?.['Animations.json'] ?? [];
  const current = list[selectedId] ?? null;

  const patchCurrent = (patch: Partial<MVAnimation>) => {
    if (!current) return;
    const next = [...list];
    next[selectedId] = { ...current, ...patch };
    updateFile('Animations.json', next);
  };

  const setFrameCount = (count: number) => {
    if (!current) return;
    const clamped = Math.max(1, Math.min(200, count));
    const nextFrames = [...current.frames];
    while (nextFrames.length < clamped) nextFrames.push([]);
    if (nextFrames.length > clamped) nextFrames.length = clamped;
    patchCurrent({ frames: nextFrames });
  };

  return (
    <div className="flex flex-1 flex-col gap-4 lg:flex-row">
      <EntryListPane
        projectId={projectId}
        items={list}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onChangeList={(next) => updateFile('Animations.json', next)}
        createDefault={createDefaultAnimation}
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
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <DbField label={t('db.name')}>
                <input type="text" disabled={!canEdit} value={current.name} onChange={(e) => patchCurrent({ name: e.target.value })} className={dbInputCls} />
              </DbField>
              <DbField label={t('db.position')}>
                <select disabled={!canEdit} value={current.position} onChange={(e) => patchCurrent({ position: Number(e.target.value) })} className={dbSelectCls}>
                  {ANIM_POSITIONS[locale].map((l, i) => <option key={i} value={i}>{l}</option>)}
                </select>
              </DbField>
              <DbField label={t('db.maxFrames')}>
                <input
                  type="number"
                  min={1}
                  max={200}
                  disabled={!canEdit}
                  value={current.frames.length}
                  onChange={(e) => setFrameCount(Number(e.target.value) || 1)}
                  className={`${dbInputCls} font-mono`}
                />
              </DbField>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <ImagePickerButton
                projectId={projectId}
                category="animations"
                label="Image 1"
                name={current.animation1Name}
                hue={current.animation1Hue}
                showHue
                disabled={!canEdit}
                onChange={(animation1Name, animation1Hue) => patchCurrent({ animation1Name, animation1Hue })}
              />
              <ImagePickerButton
                projectId={projectId}
                category="animations"
                label="Image 2"
                name={current.animation2Name}
                hue={current.animation2Hue}
                showHue
                disabled={!canEdit}
                onChange={(animation2Name, animation2Hue) => patchCurrent({ animation2Name, animation2Hue })}
              />
            </div>
          </DbCard>

          <DbCard
            title={`${t('db.timings')} (${current.timings.length})`}
            action={
              canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    patchCurrent({
                      timings: [
                        ...current.timings,
                        { frame: 0, flashColor: [255, 255, 255, 255], flashDuration: 5, flashScope: 0, se: null },
                      ],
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
            {current.timings.length === 0 ? (
              <p className="text-xs text-slate-500">{t('db.noRows')}</p>
            ) : (
              <div className="space-y-2">
                {current.timings.map((tm, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 p-2 sm:grid-cols-[70px_1.3fr_120px_70px_32px]"
                  >
                    <input
                      type="number"
                      min={0}
                      disabled={!canEdit}
                      value={tm.frame + 1}
                      title="Frame"
                      onChange={(e) => {
                        const next = [...current.timings];
                        next[idx] = { ...tm, frame: Math.max(0, (Number(e.target.value) || 1) - 1) };
                        patchCurrent({ timings: next });
                      }}
                      className={`${dbInputCls} font-mono`}
                    />
                    <AudioPickerButton
                      projectId={projectId}
                      category="se"
                      compact
                      value={tm.se ?? { name: '', volume: 90, pitch: 100, pan: 0 }}
                      disabled={!canEdit}
                      onChange={(se) => {
                        const next = [...current.timings];
                        next[idx] = { ...tm, se: se.name ? se : null };
                        patchCurrent({ timings: next });
                      }}
                    />
                    <select
                      disabled={!canEdit}
                      value={tm.flashScope}
                      onChange={(e) => {
                        const next = [...current.timings];
                        next[idx] = { ...tm, flashScope: Number(e.target.value) };
                        patchCurrent({ timings: next });
                      }}
                      className={dbSelectCls}
                    >
                      {FLASH_SCOPES[locale].map((l, i) => <option key={i} value={i}>{l}</option>)}
                    </select>
                    <input
                      type="number"
                      min={1}
                      disabled={!canEdit}
                      value={tm.flashDuration}
                      title="Duration"
                      onChange={(e) => {
                        const next = [...current.timings];
                        next[idx] = { ...tm, flashDuration: Math.max(1, Number(e.target.value) || 1) };
                        patchCurrent({ timings: next });
                      }}
                      className={`${dbInputCls} font-mono`}
                    />
                    {canEdit ? (
                      <button
                        type="button"
                        onClick={() => patchCurrent({ timings: current.timings.filter((_, i) => i !== idx) })}
                        className="flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-800 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : <div />}
                  </div>
                ))}
              </div>
            )}
          </DbCard>

          {rawOpen && (
            <RawJsonInspector
              title={`Animations[${current.id}]`}
              value={current}
              canEdit={canEdit}
              onClose={() => setRawOpen(false)}
              onApply={(next) => {
                const arr = [...list];
                arr[selectedId] = next as MVAnimation;
                updateFile('Animations.json', arr);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
