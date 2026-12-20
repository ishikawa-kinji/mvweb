import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Map as MapIcon, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { apiRequestText, ApiError } from '../../api/client';
import { Badge } from '../../components/Badge';
import { useI18n } from '../../i18n/I18nContext';
import type {
  MVActor,
  MVAnimation,
  MVArmor,
  MVClass,
  MVCommonEvent,
  MVEnemy,
  MVItem,
  MVMapInfo,
  MVSkill,
  MVState,
  MVSystem,
  MVTileset,
  MVTroop,
  MVWeapon,
} from '../database/types';
import { createDefaultMapEvent } from './defaults';
import { EventPageEditor } from './components/EventPageEditor';
import type { EventReferenceData, MVMapData, MVMapEvent } from './types';
import { useCollab } from '../collab/CollabContext';
import { SoftLockBanner } from '../collab/CollabWidgets';
import { useYjsDoc } from '../collab/useYjsDoc';
import {
  applyMapDataDiffToYDoc,
  readMapDataFromYDoc,
  seedMapYDoc,
} from '../collab/yjsSync';

function mapFilename(mapId: number): string {
  return `Map${String(mapId).padStart(3, '0')}.json`;
}

export function MapEventsWorkspace({
  projectId,
  canEdit,
  onSavedAny,
  onDirtyChange,
}: {
  projectId: string;
  canEdit: boolean;
  onSavedAny?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const { t } = useI18n();
  const collab = useCollab();
  const [refs, setRefs] = useState<Omit<EventReferenceData, 'mapEvents'> | null>(null);
  const [loadingRefs, setLoadingRefs] = useState(true);
  const [selectedMapId, setSelectedMapId] = useState<number>(1);
  const [mapData, setMapData] = useState<MVMapData | null>(null);
  const mapDataRef = useRef<MVMapData | null>(null);
  mapDataRef.current = mapData;
  const [origMapText, setOrigMapText] = useState('');
  const [isDirty, setIsDirty] = useState(false);
  const [loadingMap, setLoadingMap] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const activeDocKey = selectedMapId > 0 ? `data/${mapFilename(selectedMapId)}` : '';

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    collab?.setPresence({
      activeTab: 'events',
      activeFile: activeDocKey,
      editing: isDirty,
    });
  }, [collab, activeDocKey, isDirty]);

  const { docRef: mapYDocRef, trySeed: trySeedMap } = useYjsDoc({
    docKey: loadingRefs ? null : activeDocKey || null,
    canEdit,
    onSeed: (doc) => {
      if (mapDataRef.current) seedMapYDoc(doc, mapDataRef.current);
    },
    onRemoteChange: (doc) => {
      const base = mapDataRef.current;
      if (!base) return;
      const merged = readMapDataFromYDoc(doc, base);
      setMapData(merged);
      setIsDirty(true);
    },
    onFileSaved: (savedBy) => {
      if (mapDataRef.current) {
        setOrigMapText(JSON.stringify(mapDataRef.current));
      }
      setIsDirty(false);
      setMsg(savedBy ? `${mapFilename(selectedMapId)} (${savedBy})` : mapFilename(selectedMapId));
    },
  });

  useEffect(() => {
    if (mapData) {
      trySeedMap((doc) => seedMapYDoc(doc, mapData));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapData !== null, activeDocKey]);

  const reloadEpoch = collab?.reloadEpoch ?? 0;
  useEffect(() => {
    if (reloadEpoch > 0) {
      void loadRefs().then(() => {
        if (selectedMapId > 0) void loadMap(selectedMapId);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadEpoch]);

  const loadRefs = useCallback(async () => {
    setLoadingRefs(true);
    setError('');
    try {
      const fetchJson = async <T,>(file: string) =>
        JSON.parse(
          await apiRequestText(`/projects/${encodeURIComponent(projectId)}/data/${file}`),
        ) as T;

      const fetchOptional = async <T,>(file: string, fallback: T): Promise<T> => {
        try {
          return await fetchJson<T>(file);
        } catch {
          return fallback;
        }
      };

      const [
        system,
        mapInfos,
        actors,
        items,
        weapons,
        armors,
        skills,
        states,
        commonEvents,
        classes,
        enemies,
        troops,
        animations,
        tilesets,
      ] = await Promise.all([
        fetchJson<MVSystem>('System.json'),
        fetchJson<(MVMapInfo | null)[]>('MapInfos.json'),
        fetchJson<(MVActor | null)[]>('Actors.json'),
        fetchJson<(MVItem | null)[]>('Items.json'),
        fetchJson<(MVWeapon | null)[]>('Weapons.json'),
        fetchJson<(MVArmor | null)[]>('Armors.json'),
        fetchJson<(MVSkill | null)[]>('Skills.json'),
        fetchJson<(MVState | null)[]>('States.json'),
        fetchJson<(MVCommonEvent | null)[]>('CommonEvents.json'),
        fetchOptional<(MVClass | null)[]>('Classes.json', []),
        fetchOptional<(MVEnemy | null)[]>('Enemies.json', []),
        fetchOptional<(MVTroop | null)[]>('Troops.json', []),
        fetchOptional<(MVAnimation | null)[]>('Animations.json', []),
        fetchOptional<(MVTileset | null)[]>('Tilesets.json', []),
      ]);

      setRefs({
        projectId,
        system,
        mapInfos,
        actors,
        items,
        weapons,
        armors,
        skills,
        states,
        commonEvents,
        classes,
        enemies,
        troops,
        animations,
        tilesets,
      });

      const firstMap = mapInfos.find((m) => Boolean(m));
      if (firstMap) setSelectedMapId(firstMap.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingRefs(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadRefs();
  }, [loadRefs]);

  const loadMap = useCallback(
    async (mapId: number) => {
      setLoadingMap(true);
      setError('');
      setMsg('');
      try {
        const fname = mapFilename(mapId);
        const text = await apiRequestText(
          `/projects/${encodeURIComponent(projectId)}/data/${fname}`,
        );
        const parsed = JSON.parse(text) as MVMapData;
        setMapData(parsed);
        setOrigMapText(text);
        setIsDirty(false);
        const firstEv = parsed.events.find((e) => Boolean(e));
        setSelectedEventId(firstEv ? firstEv.id : null);
      } catch (err) {
        setMapData(null);
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoadingMap(false);
      }
    },
    [projectId],
  );

  useEffect(() => {
    if (refs && selectedMapId > 0) {
      void loadMap(selectedMapId);
    }
  }, [refs, selectedMapId, loadMap]);

  const orderedMaps = useMemo(() => {
    if (!refs) return [];
    const list = refs.mapInfos.filter((m): m is MVMapInfo => Boolean(m));
    const byParent = new Map<number, MVMapInfo[]>();
    for (const m of list) {
      const arr = byParent.get(m.parentId) ?? [];
      arr.push(m);
      byParent.set(m.parentId, arr);
    }
    for (const arr of byParent.values()) {
      arr.sort((a, b) => a.order - b.order);
    }
    const result: { info: MVMapInfo; depth: number }[] = [];
    const walk = (parentId: number, depth: number) => {
      for (const m of byParent.get(parentId) ?? []) {
        result.push({ info: m, depth });
        walk(m.id, depth + 1);
      }
    };
    walk(0, 0);
    return result;
  }, [refs]);

  const currentEvent = useMemo(() => {
    if (!mapData || selectedEventId === null) return null;
    return mapData.events[selectedEventId] ?? null;
  }, [mapData, selectedEventId]);

  const fullRefs = useMemo<EventReferenceData | null>(() => {
    if (!refs) return null;
    const mapEvents = (mapData?.events ?? [])
      .filter((e): e is MVMapEvent => Boolean(e))
      .map((e) => ({ id: e.id, name: e.name }));
    return { ...refs, mapEvents };
  }, [refs, mapData]);

  const updateMapEvents = (nextEvents: (MVMapEvent | null)[]) => {
    if (!mapData) return;
    const next = { ...mapData, events: nextEvents };
    if (mapYDocRef.current) {
      applyMapDataDiffToYDoc(mapYDocRef.current, mapData, next);
    }
    setMapData(next);
    setIsDirty(true);
    setMsg('');
  };

  const handleSelectMap = (id: number) => {
    if (id === selectedMapId) return;
    if (isDirty && !window.confirm(t('workspace.data.discardPrompt'))) return;
    setSelectedMapId(id);
  };

  const handleSave = async () => {
    if (!mapData) return;
    setSaving(true);
    setError('');
    setMsg('');
    try {
      const fname = mapFilename(selectedMapId);
      const normalized = await apiRequestText(
        `/projects/${encodeURIComponent(projectId)}/data/${fname}`,
        {
          method: 'PUT',
          body: JSON.stringify(mapData),
        },
      );
      setMapData(JSON.parse(normalized) as MVMapData);
      setOrigMapText(normalized);
      setIsDirty(false);
      setMsg(t('workspace.data.savedMsg', { file: fname }));
      onSavedAny?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (canEdit && isDirty && !saving) void handleSave();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleRevert = () => {
    if (!origMapText) return;
    setMapData(JSON.parse(origMapText) as MVMapData);
    setIsDirty(false);
  };

  const handleNewEvent = () => {
    if (!mapData) return;
    const arr = mapData.events.length === 0 ? [null] : [...mapData.events];
    const nextId = arr.length;
    arr.push(createDefaultMapEvent(nextId, 0, 0));
    updateMapEvents(arr);
    setSelectedEventId(nextId);
  };

  const handleDuplicateEvent = () => {
    if (!mapData || !currentEvent) return;
    const arr = [...mapData.events];
    const nextId = arr.length;
    const clone = JSON.parse(JSON.stringify(currentEvent)) as MVMapEvent;
    clone.id = nextId;
    clone.name = `${currentEvent.name} (Copy)`;
    arr.push(clone);
    updateMapEvents(arr);
    setSelectedEventId(nextId);
  };

  const handleDeleteEvent = () => {
    if (!mapData || !currentEvent) return;
    if (!window.confirm(t('events.confirmDeleteEvent', { name: currentEvent.name }))) return;
    const arr = [...mapData.events];
    arr[currentEvent.id] = null;
    // Trim trailing nulls so empty map returns cleanly to []
    while (arr.length > 1 && arr[arr.length - 1] === null) arr.pop();
    if (arr.length === 1 && arr[0] === null) arr.length = 0;
    updateMapEvents(arr);
    const next = arr.find((e) => Boolean(e));
    setSelectedEventId(next ? next.id : null);
  };

  if (loadingRefs) {
    return <div className="p-8 text-sm text-slate-400">{t('app.loading')}</div>;
  }

  return (
    <div className="flex flex-1 flex-col space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold text-white">{t('events.title')}</h2>
          <Badge variant="sky">{mapFilename(selectedMapId)}</Badge>
          {isDirty && <Badge variant="amber">{t('app.unsavedChanges')}</Badge>}
        </div>

        {canEdit && (
          <div className="flex items-center gap-2">
            {isDirty && (
              <button
                type="button"
                onClick={handleRevert}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t('db.revert')}
              </button>
            )}
            <button
              type="button"
              disabled={saving || !isDirty}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? t('app.saving') : t('events.saveMap')}
            </button>
          </div>
        )}
      </div>
      {activeDocKey && <SoftLockBanner file={activeDocKey} yjsEnabled />}

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {error}
        </div>
      )}
      {msg && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          {msg}
        </div>
      )}

      <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-[260px_1fr]">
        {/* Left pane: Maps + Events */}
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2">
            <div className="mb-1.5 flex items-center gap-1.5 px-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              <MapIcon className="h-3.5 w-3.5" />
              {t('events.maps')}
            </div>
            <div className="max-h-52 space-y-0.5 overflow-y-auto">
              {orderedMaps.map(({ info, depth }) => (
                <button
                  key={info.id}
                  type="button"
                  onClick={() => handleSelectMap(info.id)}
                  style={{ paddingLeft: `${8 + depth * 12}px` }}
                  className={`flex w-full items-center gap-1.5 rounded-lg py-1.5 pr-2 text-left text-xs transition ${
                    info.id === selectedMapId
                      ? 'bg-indigo-600/25 font-medium text-white'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span className="font-mono text-[10px] text-slate-500">
                    {String(info.id).padStart(3, '0')}
                  </span>
                  <span className="truncate">{info.name || '—'}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2">
            <div className="mb-2 flex items-center justify-between px-2">
              <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                {t('events.eventsList')}
              </span>
              {canEdit && (
                <div className="flex items-center gap-1">
                  <button type="button" onClick={handleNewEvent} title={t('events.newEvent')} className="rounded p-1 text-slate-300 hover:bg-slate-800 hover:text-indigo-300">
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" disabled={!currentEvent} onClick={handleDuplicateEvent} title={t('db.actionDuplicate')} className="rounded p-1 text-slate-300 hover:bg-slate-800 disabled:opacity-40">
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" disabled={!currentEvent} onClick={handleDeleteEvent} title={t('app.delete')} className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-300 disabled:opacity-40">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="max-h-80 space-y-0.5 overflow-y-auto">
              {loadingMap ? (
                <div className="p-3 text-xs text-slate-500">{t('app.loading')}</div>
              ) : (mapData?.events ?? []).filter(Boolean).length === 0 ? (
                <div className="p-3 text-center text-xs text-slate-500">{t('events.noEventsOnMap')}</div>
              ) : (
                (mapData?.events ?? [])
                  .filter((e): e is MVMapEvent => Boolean(e))
                  .map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedEventId(ev.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                        ev.id === selectedEventId
                          ? 'bg-indigo-600/25 font-medium text-white'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <span className="min-w-0 truncate">
                        <span className="mr-1.5 font-mono text-[10px] text-slate-500">
                          #{String(ev.id).padStart(3, '0')}
                        </span>
                        {ev.name}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-slate-500">
                        {ev.x},{ev.y}
                      </span>
                    </button>
                  ))
              )}
            </div>
          </div>
        </div>

        {/* Main event editor area */}
        <div className="min-w-0 space-y-4">
          {!currentEvent || !fullRefs ? (
            <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-900/40 text-sm text-slate-500">
              {t('events.selectEvent')}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4 sm:grid-cols-[1fr_80px_80px_1fr]">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-400">
                    {t('db.name')}
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={currentEvent.name}
                    onChange={(e) => {
                      const arr = [...mapData!.events];
                      arr[currentEvent.id] = { ...currentEvent, name: e.target.value };
                      updateMapEvents(arr);
                    }}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-400">X</label>
                  <input
                    type="number"
                    min={0}
                    disabled={!canEdit}
                    value={currentEvent.x}
                    onChange={(e) => {
                      const arr = [...mapData!.events];
                      arr[currentEvent.id] = { ...currentEvent, x: Number(e.target.value) || 0 };
                      updateMapEvents(arr);
                    }}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-400">Y</label>
                  <input
                    type="number"
                    min={0}
                    disabled={!canEdit}
                    value={currentEvent.y}
                    onChange={(e) => {
                      const arr = [...mapData!.events];
                      arr[currentEvent.id] = { ...currentEvent, y: Number(e.target.value) || 0 };
                      updateMapEvents(arr);
                    }}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-400">
                    {t('db.note')}
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={currentEvent.note}
                    onChange={(e) => {
                      const arr = [...mapData!.events];
                      arr[currentEvent.id] = { ...currentEvent, note: e.target.value };
                      updateMapEvents(arr);
                    }}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
                  />
                </div>
              </div>

              <EventPageEditor
                event={currentEvent}
                refs={fullRefs}
                canEdit={canEdit}
                onChangeEvent={(nextEv) => {
                  const arr = [...mapData!.events];
                  arr[nextEv.id] = nextEv;
                  updateMapEvents(arr);
                }}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
