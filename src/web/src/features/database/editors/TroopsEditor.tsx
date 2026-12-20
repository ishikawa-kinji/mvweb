import { useMemo, useRef, useState } from 'react';
import { Code2, Plus, Trash2 } from 'lucide-react';
import { imgAssetUrl } from '../../../components/pickers/assetUrls';
import { useI18n } from '../../../i18n/I18nContext';
import { flattenBlocks, unflattenCommands } from '../../events/converter';
import { EventBlockList } from '../../events/components/EventBlockList';
import type { EventReferenceData } from '../../events/types';
import { TROOP_SPANS } from '../constants';
import { useDatabase } from '../DatabaseContext';
import { createDefaultTroop } from '../defaults';
import type { MVTroop } from '../types';
import { EntryListPane } from '../components/EntryListPane';
import { RawJsonInspector } from '../components/RawJsonInspector';
import { DbCard, DbField, dbInputCls, dbSelectCls } from '../components/uiHelpers';

const STAGE_W = 816;
const STAGE_H = 624;

export function TroopsEditor() {
  const { t, locale } = useI18n();
  const { projectId, data, mapInfos, canEdit, updateFile } = useDatabase();
  const [selectedId, setSelectedId] = useState(1);
  const [pageIdx, setPageIdx] = useState(0);
  const [rawOpen, setRawOpen] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const list = data?.['Troops.json'] ?? [];
  const enemies = data?.['Enemies.json'] ?? [];
  const sys = data?.['System.json'];
  const current = list[selectedId] ?? null;

  const refs = useMemo<EventReferenceData>(
    () => ({
      projectId,
      system: sys ?? null,
      mapInfos,
      actors: data?.['Actors.json'] ?? [],
      items: data?.['Items.json'] ?? [],
      weapons: data?.['Weapons.json'] ?? [],
      armors: data?.['Armors.json'] ?? [],
      skills: data?.['Skills.json'] ?? [],
      states: data?.['States.json'] ?? [],
      commonEvents: data?.['CommonEvents.json'] ?? [],
      classes: data?.['Classes.json'] ?? [],
      enemies: data?.['Enemies.json'] ?? [],
      troops: data?.['Troops.json'] ?? [],
      animations: data?.['Animations.json'] ?? [],
      tilesets: data?.['Tilesets.json'] ?? [],
    }),
    [projectId, sys, mapInfos, data],
  );

  const activePage = current?.pages[pageIdx] ?? current?.pages[0];
  const pageBlocks = useMemo(() => (activePage ? unflattenCommands(activePage.list) : []), [activePage]);

  const patchCurrent = (patch: Partial<MVTroop>) => {
    if (!current) return;
    const next = [...list];
    next[selectedId] = { ...current, ...patch };
    updateFile('Troops.json', next);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (dragIdx === null || !current || !stageRef.current || !canEdit) return;
    const rect = stageRef.current.getBoundingClientRect();
    const x = Math.round(Math.max(0, Math.min(STAGE_W, ((e.clientX - rect.left) / rect.width) * STAGE_W)));
    const y = Math.round(Math.max(0, Math.min(STAGE_H, ((e.clientY - rect.top) / rect.height) * STAGE_H)));
    const nextMembers = [...current.members];
    nextMembers[dragIdx] = { ...nextMembers[dragIdx], x, y };
    patchCurrent({ members: nextMembers });
  };

  const bb1 = sys?.battleback1Name ? imgAssetUrl(projectId, 'battlebacks1', sys.battleback1Name) : '';
  const bb2 = sys?.battleback2Name ? imgAssetUrl(projectId, 'battlebacks2', sys.battleback2Name) : '';
  const battlerCat = sys?.optSideView ? 'sv_enemies' : 'enemies';

  return (
    <div className="flex flex-1 flex-col gap-4 lg:flex-row">
      <EntryListPane
        projectId={projectId}
        items={list}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onChangeList={(next) => updateFile('Troops.json', next)}
        createDefault={createDefaultTroop}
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
            <div className="max-w-sm">
              <DbField label={t('db.name')}>
                <input type="text" disabled={!canEdit} value={current.name} onChange={(e) => patchCurrent({ name: e.target.value })} className={dbInputCls} />
              </DbField>
            </div>
          </DbCard>

          <DbCard title={t('db.battleStage')}>
            <div
              ref={stageRef}
              onPointerMove={handlePointerMove}
              onPointerUp={() => setDragIdx(null)}
              onPointerLeave={() => setDragIdx(null)}
              className="relative mx-auto w-full max-w-[680px] overflow-hidden rounded-lg border border-slate-700 bg-black select-none"
              style={{ aspectRatio: `${STAGE_W} / ${STAGE_H}` }}
            >
              {bb1 && <img src={bb1} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" />}
              {bb2 && <img src={bb2} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" />}

              {current.members.map((m, idx) => {
                const enemy = enemies[m.enemyId];
                if (!enemy) return null;
                return (
                  <div
                    key={idx}
                    onPointerDown={(e) => {
                      if (!canEdit) return;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setDragIdx(idx);
                    }}
                    className={`absolute -translate-x-1/2 -translate-y-full ${canEdit ? 'cursor-grab active:cursor-grabbing' : ''} ${m.hidden ? 'opacity-40' : ''}`}
                    style={{
                      left: `${(m.x / STAGE_W) * 100}%`,
                      top: `${(m.y / STAGE_H) * 100}%`,
                    }}
                    title={`${enemy.name} (${m.x}, ${m.y})`}
                  >
                    {enemy.battlerName ? (
                      <img
                        src={imgAssetUrl(projectId, battlerCat, enemy.battlerName)}
                        alt={enemy.name}
                        draggable={false}
                        className="max-h-40 w-auto drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]"
                        style={{ filter: enemy.battlerHue ? `hue-rotate(${enemy.battlerHue}deg)` : undefined }}
                      />
                    ) : (
                      <div className="rounded border border-amber-400 bg-black/80 px-2 py-1 text-[10px] text-amber-200">
                        {enemy.name || `#${enemy.id}`}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-center text-[11px] text-slate-500">{t('db.dragEnemyHint')}</p>
          </DbCard>

          <DbCard
            title={`${t('db.troopMembers')} (${current.members.length})`}
            action={
              canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    patchCurrent({
                      members: [...current.members, { enemyId: 1, x: 408, y: 436, hidden: false }],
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
              {current.members.map((m, idx) => (
                <div key={idx} className="grid grid-cols-1 gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 p-2 sm:grid-cols-[1.5fr_90px_90px_100px_32px]">
                  <select
                    disabled={!canEdit}
                    value={m.enemyId}
                    onChange={(e) => {
                      const next = [...current.members];
                      next[idx] = { ...m, enemyId: Number(e.target.value) };
                      patchCurrent({ members: next });
                    }}
                    className={dbSelectCls}
                  >
                    {enemies.filter(Boolean).map((en) => (
                      <option key={en!.id} value={en!.id}>{en!.id}: {en!.name || '—'}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    disabled={!canEdit}
                    value={m.x}
                    onChange={(e) => {
                      const next = [...current.members];
                      next[idx] = { ...m, x: Number(e.target.value) || 0 };
                      patchCurrent({ members: next });
                    }}
                    className={`${dbInputCls} font-mono`}
                  />
                  <input
                    type="number"
                    disabled={!canEdit}
                    value={m.y}
                    onChange={(e) => {
                      const next = [...current.members];
                      next[idx] = { ...m, y: Number(e.target.value) || 0 };
                      patchCurrent({ members: next });
                    }}
                    className={`${dbInputCls} font-mono`}
                  />
                  <label className="flex items-center gap-1.5 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={m.hidden}
                      onChange={(e) => {
                        const next = [...current.members];
                        next[idx] = { ...m, hidden: e.target.checked };
                        patchCurrent({ members: next });
                      }}
                      className="h-3.5 w-3.5 accent-indigo-500"
                    />
                    {t('db.hidden')}
                  </label>
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() => patchCurrent({ members: current.members.filter((_, i) => i !== idx) })}
                      className="flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-800 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : <div />}
                </div>
              ))}
            </div>
          </DbCard>

          <DbCard
            title={`${t('db.battlePages')} (${current.pages.length})`}
            action={
              canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    const nextPages = [
                      ...current.pages,
                      {
                        conditions: {
                          actorHp: 50, actorId: 1, actorValid: false,
                          enemyHp: 50, enemyIndex: 0, enemyValid: false,
                          switchId: 1, switchValid: false,
                          turnA: 0, turnB: 0, turnEnding: false, turnValid: false,
                        },
                        list: [{ code: 0, indent: 0, parameters: [] }],
                        span: 0,
                      },
                    ];
                    patchCurrent({ pages: nextPages });
                    setPageIdx(nextPages.length - 1);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200 hover:border-indigo-500"
                >
                  <Plus className="h-3 w-3" /> {t('events.newPage')}
                </button>
              )
            }
          >
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1">
                {current.pages.map((p, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setPageIdx(idx)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                      (current.pages[pageIdx] ? pageIdx : 0) === idx
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-950 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                    }`}
                  >
                    Page {idx + 1} ({TROOP_SPANS[locale][p.span] ?? p.span})
                  </button>
                ))}
              </div>
              {activePage && (
                <EventBlockList
                  blocks={pageBlocks}
                  refs={refs}
                  canEdit={canEdit}
                  onChange={(nextBlocks) => {
                    const targetIdx = current.pages[pageIdx] ? pageIdx : 0;
                    const nextPages = [...current.pages];
                    nextPages[targetIdx] = { ...activePage, list: flattenBlocks(nextBlocks, 0) };
                    patchCurrent({ pages: nextPages });
                  }}
                />
              )}
            </div>
          </DbCard>

          {rawOpen && (
            <RawJsonInspector
              title={`Troops[${current.id}]`}
              value={current}
              canEdit={canEdit}
              onClose={() => setRawOpen(false)}
              onApply={(next) => {
                const arr = [...list];
                arr[selectedId] = next as MVTroop;
                updateFile('Troops.json', arr);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
