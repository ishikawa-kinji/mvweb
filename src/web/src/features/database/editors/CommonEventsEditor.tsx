import { useMemo, useState } from 'react';
import { Code2 } from 'lucide-react';
import { useI18n } from '../../../i18n/I18nContext';
import { flattenBlocks, unflattenCommands } from '../../events/converter';
import { EventBlockList } from '../../events/components/EventBlockList';
import type { EventReferenceData } from '../../events/types';
import { COMMON_EVENT_TRIGGERS } from '../constants';
import { useDatabase } from '../DatabaseContext';
import { createDefaultCommonEvent } from '../defaults';
import type { MVCommonEvent } from '../types';
import { EntryListPane } from '../components/EntryListPane';
import { RawJsonInspector } from '../components/RawJsonInspector';
import { DbCard, DbField, dbInputCls, dbSelectCls } from '../components/uiHelpers';

export function CommonEventsEditor() {
  const { t, locale } = useI18n();
  const { projectId, data, mapInfos, canEdit, updateFile } = useDatabase();
  const [selectedId, setSelectedId] = useState(1);
  const [rawOpen, setRawOpen] = useState(false);

  const list = data?.['CommonEvents.json'] ?? [];
  const switches = data?.['System.json']?.switches ?? [];
  const current = list[selectedId] ?? null;

  const refs = useMemo<EventReferenceData>(
    () => ({
      projectId,
      system: data?.['System.json'] ?? null,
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
    [projectId, data, mapInfos],
  );

  const blocks = useMemo(() => (current ? unflattenCommands(current.list) : []), [current]);

  const patchCurrent = (patch: Partial<MVCommonEvent>) => {
    if (!current) return;
    const next = [...list];
    next[selectedId] = { ...current, ...patch };
    updateFile('CommonEvents.json', next);
  };

  return (
    <div className="flex flex-1 flex-col gap-4 lg:flex-row">
      <EntryListPane
        projectId={projectId}
        items={list}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onChangeList={(next) => updateFile('CommonEvents.json', next)}
        createDefault={createDefaultCommonEvent}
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
              <DbField label={t('db.trigger')}>
                <select disabled={!canEdit} value={current.trigger} onChange={(e) => patchCurrent({ trigger: Number(e.target.value) })} className={dbSelectCls}>
                  {COMMON_EVENT_TRIGGERS[locale].map((l, i) => <option key={i} value={i}>{l}</option>)}
                </select>
              </DbField>
              <DbField label={t('db.switch')}>
                <select disabled={!canEdit || current.trigger === 0} value={current.switchId} onChange={(e) => patchCurrent({ switchId: Number(e.target.value) })} className={dbSelectCls}>
                  {switches.slice(1).map((name, i) => (
                    <option key={i + 1} value={i + 1}>
                      {String(i + 1).padStart(4, '0')}: {name || '—'}
                    </option>
                  ))}
                </select>
              </DbField>
            </div>
          </DbCard>

          <DbCard
            title={`${t('db.eventCommands')} (${Math.max(0, current.list.length - 1)})`}
          >
            <EventBlockList
              blocks={blocks}
              refs={refs}
              canEdit={canEdit}
              onChange={(nextBlocks) => patchCurrent({ list: flattenBlocks(nextBlocks, 0) })}
            />
          </DbCard>

          {rawOpen && (
            <RawJsonInspector
              title={`CommonEvents[${current.id}]`}
              value={current}
              canEdit={canEdit}
              onClose={() => setRawOpen(false)}
              onApply={(next) => {
                const arr = [...list];
                arr[selectedId] = next as MVCommonEvent;
                updateFile('CommonEvents.json', arr);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
