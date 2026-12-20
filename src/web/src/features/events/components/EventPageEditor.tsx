import { useEffect, useMemo, useState } from 'react';
import { Copy, Plus, Route, Trash2 } from 'lucide-react';
import { CharacterPickerButton } from '../../../components/pickers/CharacterPicker';
import { useI18n } from '../../../i18n/I18nContext';
import { flattenBlocks, unflattenCommands } from '../converter';
import { createDefaultEventPage } from '../defaults';
import type { EventReferenceData, MVEventPage, MVMapEvent } from '../types';
import { EventBlockList } from './EventBlockList';
import { MoveRouteEditorModal } from './MoveRouteEditorModal';

const inputCls =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60';
const selectCls =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60';

export function EventPageEditor({
  event,
  refs,
  canEdit,
  onChangeEvent,
}: {
  event: MVMapEvent;
  refs: EventReferenceData;
  canEdit: boolean;
  onChangeEvent: (next: MVMapEvent) => void;
}) {
  const { t, locale } = useI18n();
  const [pageIdx, setPageIdx] = useState(0);
  const [routeModalOpen, setRouteModalOpen] = useState(false);

  useEffect(() => {
    if (pageIdx >= event.pages.length) setPageIdx(Math.max(0, event.pages.length - 1));
  }, [event.id, event.pages.length, pageIdx]);

  const page = event.pages[pageIdx] ?? event.pages[0];
  const blocks = useMemo(() => (page ? unflattenCommands(page.list) : []), [page]);

  if (!page) return null;

  const patchPage = (patch: Partial<MVEventPage>) => {
    const nextPages = [...event.pages];
    nextPages[pageIdx] = { ...page, ...patch };
    onChangeEvent({ ...event, pages: nextPages });
  };

  const patchCond = (patch: Partial<MVEventPage['conditions']>) => {
    patchPage({ conditions: { ...page.conditions, ...patch } });
  };

  const switches = refs.system?.switches ?? [];
  const variables = refs.system?.variables ?? [];
  const cond = page.conditions;

  return (
    <div className="space-y-4">
      {/* Page tab bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/70 p-2">
        <div className="flex flex-wrap items-center gap-1">
          {event.pages.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setPageIdx(idx)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                idx === pageIdx
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {t('events.pageLabel', { n: idx + 1 })}
            </button>
          ))}
        </div>

        {canEdit && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const nextPages = [...event.pages, createDefaultEventPage()];
                onChangeEvent({ ...event, pages: nextPages });
                setPageIdx(nextPages.length - 1);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200 hover:border-indigo-500"
            >
              <Plus className="h-3 w-3" /> {t('events.newPage')}
            </button>
            <button
              type="button"
              onClick={() => {
                const clone = JSON.parse(JSON.stringify(page)) as MVEventPage;
                const nextPages = [...event.pages, clone];
                onChangeEvent({ ...event, pages: nextPages });
                setPageIdx(nextPages.length - 1);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200 hover:border-indigo-500"
            >
              <Copy className="h-3 w-3" /> {t('events.copyPage')}
            </button>
            {event.pages.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  const nextPages = event.pages.filter((_, i) => i !== pageIdx);
                  onChangeEvent({ ...event, pages: nextPages });
                  setPageIdx(Math.max(0, pageIdx - 1));
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-400 hover:border-rose-500 hover:text-rose-300"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Page settings grid */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* Conditions */}
        <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
          <h3 className="mb-2 text-[11px] font-semibold tracking-wider text-slate-300 uppercase">
            {t('events.conditions')}
          </h3>

          <label className="flex items-center gap-2">
            <input type="checkbox" disabled={!canEdit} checked={cond.switch1Valid} onChange={(e) => patchCond({ switch1Valid: e.target.checked })} className="accent-indigo-500" />
            <span className="w-16 shrink-0 text-slate-400">Switch 1</span>
            <select disabled={!canEdit || !cond.switch1Valid} value={cond.switch1Id} onChange={(e) => patchCond({ switch1Id: Number(e.target.value) })} className={selectCls}>
              {switches.slice(1).map((n, i) => <option key={i + 1} value={i + 1}>{String(i + 1).padStart(4, '0')}: {n || '—'}</option>)}
            </select>
          </label>

          <label className="flex items-center gap-2">
            <input type="checkbox" disabled={!canEdit} checked={cond.switch2Valid} onChange={(e) => patchCond({ switch2Valid: e.target.checked })} className="accent-indigo-500" />
            <span className="w-16 shrink-0 text-slate-400">Switch 2</span>
            <select disabled={!canEdit || !cond.switch2Valid} value={cond.switch2Id} onChange={(e) => patchCond({ switch2Id: Number(e.target.value) })} className={selectCls}>
              {switches.slice(1).map((n, i) => <option key={i + 1} value={i + 1}>{String(i + 1).padStart(4, '0')}: {n || '—'}</option>)}
            </select>
          </label>

          <div className="flex items-center gap-2">
            <input type="checkbox" disabled={!canEdit} checked={cond.variableValid} onChange={(e) => patchCond({ variableValid: e.target.checked })} className="accent-indigo-500" />
            <select disabled={!canEdit || !cond.variableValid} value={cond.variableId} onChange={(e) => patchCond({ variableId: Number(e.target.value) })} className={selectCls}>
              {variables.slice(1).map((n, i) => <option key={i + 1} value={i + 1}>{String(i + 1).padStart(4, '0')}: {n || '—'}</option>)}
            </select>
            <span className="text-slate-500">&gt;=</span>
            <input type="number" disabled={!canEdit || !cond.variableValid} value={cond.variableValue} onChange={(e) => patchCond({ variableValue: Number(e.target.value) || 0 })} className={`${inputCls} w-20 font-mono`} />
          </div>

          <label className="flex items-center gap-2">
            <input type="checkbox" disabled={!canEdit} checked={cond.selfSwitchValid} onChange={(e) => patchCond({ selfSwitchValid: e.target.checked })} className="accent-indigo-500" />
            <span className="w-16 shrink-0 text-slate-400">Self Sw.</span>
            <select disabled={!canEdit || !cond.selfSwitchValid} value={cond.selfSwitchCh} onChange={(e) => patchCond({ selfSwitchCh: e.target.value })} className={selectCls}>
              {['A', 'B', 'C', 'D'].map((ch) => <option key={ch} value={ch}>{ch}</option>)}
            </select>
          </label>

          <label className="flex items-center gap-2">
            <input type="checkbox" disabled={!canEdit} checked={cond.itemValid} onChange={(e) => patchCond({ itemValid: e.target.checked })} className="accent-indigo-500" />
            <span className="w-16 shrink-0 text-slate-400">Item</span>
            <select disabled={!canEdit || !cond.itemValid} value={cond.itemId} onChange={(e) => patchCond({ itemId: Number(e.target.value) })} className={selectCls}>
              {refs.items.filter(Boolean).map((it) => <option key={it!.id} value={it!.id}>{it!.id}: {it!.name || '—'}</option>)}
            </select>
          </label>

          <label className="flex items-center gap-2">
            <input type="checkbox" disabled={!canEdit} checked={cond.actorValid} onChange={(e) => patchCond({ actorValid: e.target.checked })} className="accent-indigo-500" />
            <span className="w-16 shrink-0 text-slate-400">Actor</span>
            <select disabled={!canEdit || !cond.actorValid} value={cond.actorId} onChange={(e) => patchCond({ actorId: Number(e.target.value) })} className={selectCls}>
              {refs.actors.filter(Boolean).map((a) => <option key={a!.id} value={a!.id}>{a!.id}: {a!.name || '—'}</option>)}
            </select>
          </label>
        </div>

        {/* Graphic & Options */}
        <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
          <h3 className="text-[11px] font-semibold tracking-wider text-slate-300 uppercase">
            {t('events.graphicAndOptions')}
          </h3>
          <div className="flex items-start gap-3">
            <CharacterPickerButton
              projectId={refs.projectId}
              characterName={page.image.characterName}
              characterIndex={page.image.characterIndex}
              disabled={!canEdit}
              onChange={(characterName, characterIndex) =>
                patchPage({ image: { ...page.image, characterName, characterIndex, tileId: characterName ? 0 : page.image.tileId } })
              }
            />
            <div className="flex-1 space-y-2">
              <div>
                <div className="mb-1 text-[10px] text-slate-400">Direction</div>
                <select disabled={!canEdit} value={page.image.direction} onChange={(e) => patchPage({ image: { ...page.image, direction: Number(e.target.value) } })} className={selectCls}>
                  <option value={2}>{locale === 'de' ? 'Unten (2)' : 'Down (2)'}</option>
                  <option value={4}>{locale === 'de' ? 'Links (4)' : 'Left (4)'}</option>
                  <option value={6}>{locale === 'de' ? 'Rechts (6)' : 'Right (6)'}</option>
                  <option value={8}>{locale === 'de' ? 'Oben (8)' : 'Up (8)'}</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px] text-slate-300">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" disabled={!canEdit} checked={page.walkAnime} onChange={(e) => patchPage({ walkAnime: e.target.checked })} className="accent-indigo-500" />
                  Walk Anim
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" disabled={!canEdit} checked={page.stepAnime} onChange={(e) => patchPage({ stepAnime: e.target.checked })} className="accent-indigo-500" />
                  Step Anim
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" disabled={!canEdit} checked={page.directionFix} onChange={(e) => patchPage({ directionFix: e.target.checked })} className="accent-indigo-500" />
                  Dir. Fix
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" disabled={!canEdit} checked={page.through} onChange={(e) => patchPage({ through: e.target.checked })} className="accent-indigo-500" />
                  Through
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Trigger, Priority, Movement */}
        <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
          <h3 className="text-[11px] font-semibold tracking-wider text-slate-300 uppercase">
            {t('events.behavior')}
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="mb-1 text-[10px] text-slate-400">Priority</div>
              <select disabled={!canEdit} value={page.priorityType} onChange={(e) => patchPage({ priorityType: Number(e.target.value) })} className={selectCls}>
                <option value={0}>Below chars</option>
                <option value={1}>Same as chars</option>
                <option value={2}>Above chars</option>
              </select>
            </div>
            <div>
              <div className="mb-1 text-[10px] text-slate-400">Trigger</div>
              <select disabled={!canEdit} value={page.trigger} onChange={(e) => patchPage({ trigger: Number(e.target.value) })} className={selectCls}>
                <option value={0}>Action Button</option>
                <option value={1}>Player Touch</option>
                <option value={2}>Event Touch</option>
                <option value={3}>Autorun</option>
                <option value={4}>Parallel</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <div className="mb-1 text-[10px] text-slate-400">Move Type</div>
              <select disabled={!canEdit} value={page.moveType} onChange={(e) => patchPage({ moveType: Number(e.target.value) })} className={selectCls}>
                <option value={0}>Fixed</option>
                <option value={1}>Random</option>
                <option value={2}>Approach</option>
                <option value={3}>Custom</option>
              </select>
            </div>
            <div>
              <div className="mb-1 text-[10px] text-slate-400">Speed</div>
              <input type="number" min={1} max={6} disabled={!canEdit} value={page.moveSpeed} onChange={(e) => patchPage({ moveSpeed: Math.max(1, Math.min(6, Number(e.target.value) || 3)) })} className={`${inputCls} font-mono`} />
            </div>
            <div>
              <div className="mb-1 text-[10px] text-slate-400">Freq.</div>
              <input type="number" min={1} max={5} disabled={!canEdit} value={page.moveFrequency} onChange={(e) => patchPage({ moveFrequency: Math.max(1, Math.min(5, Number(e.target.value) || 3)) })} className={`${inputCls} font-mono`} />
            </div>
          </div>

          {page.moveType === 3 && (
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => setRouteModalOpen(true)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-3 py-1.5 text-xs text-indigo-200 hover:bg-indigo-500/20 disabled:opacity-50"
            >
              <Route className="h-3.5 w-3.5" />
              {t('events.editMoveRoute')} ({page.moveRoute.list.filter((c) => c.code !== 0).length})
            </button>
          )}
        </div>
      </div>

      {/* Block Event List */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
            {t('events.contents')}
          </h3>
          <span className="font-mono text-[10px] text-slate-500">
            {Math.max(0, page.list.length - 1)} cmds
          </span>
        </div>
        <EventBlockList
          blocks={blocks}
          refs={refs}
          canEdit={canEdit}
          onChange={(nextBlocks) => patchPage({ list: flattenBlocks(nextBlocks, 0) })}
        />
      </div>

      {routeModalOpen && (
        <MoveRouteEditorModal
          projectId={refs.projectId}
          value={page.moveRoute}
          onClose={() => setRouteModalOpen(false)}
          onSave={(moveRoute) => {
            patchPage({ moveRoute });
            setRouteModalOpen(false);
          }}
        />
      )}
    </div>
  );
}
