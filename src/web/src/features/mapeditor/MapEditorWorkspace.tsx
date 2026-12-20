import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Circle,
  Contrast,
  Eraser,
  Grid3X3,
  Hash,
  Layers,
  Map as MapIcon,
  PaintBucket,
  PanelLeft,
  Pencil,
  Pipette,
  Play,
  Redo2,
  RotateCcw,
  Save,
  Square,
  Undo2,
  User,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { apiRequest, apiRequestText, ApiError } from '../../api/client';
import { Badge } from '../../components/Badge';
import { imgAssetUrl } from '../../components/pickers/assetUrls';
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
import { createDefaultMapEvent } from '../events/defaults';
import type { EventReferenceData, MVMapData, MVMapEvent } from '../events/types';
import type { ExplicitLayer } from './mapTools';
import { TILE_ID_A2 } from './mvTilemap';
import type { MapEditorMode } from './pluginHooks';
import type { TilesetBitmaps } from './tileRenderer';
import { MapCanvas, type DrawTool } from './components/MapCanvas';
import { MapContextMenu } from './components/MapContextMenu';
import { MapPropertiesModal } from './components/MapPropertiesModal';
import { MapTreePanel } from './components/MapTreePanel';
import { TilesetPalette, type PaletteTab } from './components/TilesetPalette';
import { EventEditModal } from './components/EventEditModal';
import { useCollab } from '../collab/CollabContext';
import { SoftLockBanner } from '../collab/CollabWidgets';
import { useYjsDoc } from '../collab/useYjsDoc';
import {
  applyMapDataDiffToYDoc,
  readMapDataFromYDoc,
  seedMapYDoc,
} from '../collab/yjsSync';

const MAX_UNDO = 50;

function mapFilename(id: number): string {
  return `Map${String(id).padStart(3, '0')}.json`;
}

function createDefaultMapData(width = 17, height = 13, tilesetId = 1): MVMapData {
  return {
    autoplayBgm: false,
    autoplayBgs: false,
    battleback1Name: '',
    battleback2Name: '',
    bgm: { name: '', pan: 0, pitch: 100, volume: 90 },
    bgs: { name: '', pan: 0, pitch: 100, volume: 90 },
    disableDashing: false,
    displayName: '',
    encounterList: [],
    encounterStep: 30,
    height,
    note: '',
    parallaxLoopX: false,
    parallaxLoopY: false,
    parallaxName: '',
    parallaxShow: true,
    parallaxSx: 0,
    parallaxSy: 0,
    scrollType: 0,
    specifyBattleback: false,
    tilesetId,
    width,
    data: new Array<number>(width * height * 6).fill(0),
    events: [],
  };
}

export function MapEditorWorkspace({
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

  // Shared project data
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const [system, setSystem] = useState<MVSystem | null>(null);
  const [systemDirty, setSystemDirty] = useState(false);
  const [mapInfos, setMapInfos] = useState<(MVMapInfo | null)[]>([]);
  const [mapInfosDirty, setMapInfosDirty] = useState(false);
  const [tilesets, setTilesets] = useState<(MVTileset | null)[]>([]);
  const [refDb, setRefDb] = useState<Omit<EventReferenceData, 'system' | 'mapInfos' | 'mapEvents' | 'projectId'> | null>(null);

  // Active map & undo/redo
  const [selectedMapId, setSelectedMapId] = useState(1);
  const [mapData, setMapData] = useState<MVMapData | null>(null);
  const [origMapText, setOrigMapText] = useState('');
  const [mapDirty, setMapDirty] = useState(false);
  const [undoStack, setUndoStack] = useState<MVMapData[]>([]);
  const [redoStack, setRedoStack] = useState<MVMapData[]>([]);

  // Tool & UI state
  const [mode, setMode] = useState<MapEditorMode>('map');
  const [tool, setTool] = useState<DrawTool>('pen');
  const [layer, setLayer] = useState<ExplicitLayer>('auto');
  const [paletteTab, setPaletteTab] = useState<PaletteTab>('A');
  const [brush, setBrush] = useState<number[][]>([[TILE_ID_A2]]);
  const [regionId, setRegionId] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [showGrid, setShowGrid] = useState(false);
  const [showRegions, setShowRegions] = useState(false);
  const [animateWater, setAnimateWater] = useState(false);
  const [animFrame, setAnimFrame] = useState(0);

  // Resizable & toggleable panels
  const [showPalette, setShowPalette] = useState(true);
  const [showMapTree, setShowMapTree] = useState(true);
  const [leftWidth, setLeftWidth] = useState(280);
  const [paletteHeightPct, setPaletteHeightPct] = useState(64);
  const leftPaneRef = useRef<HTMLDivElement | null>(null);

  // Events, clipboard, context menu & modals
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [clipboardEvent, setClipboardEvent] = useState<MVMapEvent | null>(null);
  const [editingEvent, setEditingEvent] = useState<MVMapEvent | null>(null);
  const [propsOpen, setPropsOpen] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    tileX: number;
    tileY: number;
    event: MVMapEvent | null;
  } | null>(null);

  // Image caches
  const [bitmaps, setBitmaps] = useState<TilesetBitmaps>(new Array(9).fill(null));
  const [parallaxImage, setParallaxImage] = useState<HTMLImageElement | null>(null);
  const [charImages, setCharImages] = useState<Map<string, HTMLImageElement>>(new Map());

  const anyDirty = mapDirty || mapInfosDirty || systemDirty;
  const activeDocKey = selectedMapId > 0 ? `data/${mapFilename(selectedMapId)}` : '';
  const mapDataRef = useRef<MVMapData | null>(null);
  mapDataRef.current = mapData;

  useEffect(() => {
    onDirtyChange?.(anyDirty);
  }, [anyDirty, onDirtyChange]);

  // Presence tracking
  useEffect(() => {
    collab?.setPresence({
      activeTab: 'mapeditor',
      activeFile: activeDocKey,
      editing: mapDirty,
    });
  }, [collab, activeDocKey, mapDirty]);

  // Yjs CRDT live sync for active map (tiles + events + metadata)
  const { docRef: mapYDocRef, trySeed: trySeedMap } = useYjsDoc({
    docKey: loading ? null : activeDocKey || null,
    canEdit,
    onSeed: (doc) => {
      if (mapDataRef.current) seedMapYDoc(doc, mapDataRef.current);
    },
    onRemoteChange: (doc) => {
      const base = mapDataRef.current;
      if (!base) return;
      const merged = readMapDataFromYDoc(doc, base);
      setMapData(merged);
      setMapDirty(true);
    },
    onFileSaved: (savedBy) => {
      if (mapDataRef.current) {
        setOrigMapText(JSON.stringify(mapDataRef.current));
      }
      setMapDirty(false);
      const fname = mapFilename(selectedMapId);
      setMsg(savedBy ? `${fname} (${savedBy})` : fname);
    },
  });

  // Seed Yjs once map finishes loading if we were elected seeder
  useEffect(() => {
    if (mapData) {
      trySeedMap((doc) => seedMapYDoc(doc, mapData));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapData !== null, activeDocKey]);

  const remoteCursors = useMemo(() => {
    if (!collab || !activeDocKey) return [];
    return collab.getRemoteCursorsForFile(activeDocKey).map(({ user, cursor }) => ({
      username: user.displayName || user.username,
      color: user.color,
      x: cursor.x,
      y: cursor.y,
    }));
  }, [collab, activeDocKey]);

  // Water animation timer (only runs when enabled)
  useEffect(() => {
    if (!animateWater) {
      setAnimFrame(0);
      return;
    }
    const id = window.setInterval(() => {
      setAnimFrame((f) => (f + 1) % 12);
    }, 350);
    return () => window.clearInterval(id);
  }, [animateWater]);

  // Initial load of shared project data
  const loadShared = useCallback(async () => {
    setLoading(true);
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
        sys,
        maps,
        ts,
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
      ] = await Promise.all([
        fetchJson<MVSystem>('System.json'),
        fetchJson<(MVMapInfo | null)[]>('MapInfos.json'),
        fetchJson<(MVTileset | null)[]>('Tilesets.json'),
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
      ]);

      setSystem(sys);
      setMapInfos(maps);
      setTilesets(ts);
      setRefDb({ actors, items, weapons, armors, skills, states, commonEvents, classes, enemies, troops, animations });
      setSystemDirty(false);
      setMapInfosDirty(false);

      const firstMap = maps.find((m) => Boolean(m));
      if (firstMap) setSelectedMapId(firstMap.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadShared();
  }, [loadShared]);

  // Load active map JSON
  const loadMap = useCallback(
    async (id: number) => {
      setError('');
      setMsg('');
      try {
        const text = await apiRequestText(
          `/projects/${encodeURIComponent(projectId)}/data/${mapFilename(id)}`,
        );
        const parsed = JSON.parse(text) as MVMapData;
        setMapData(parsed);
        setOrigMapText(text);
        setMapDirty(false);
        setUndoStack([]);
        setRedoStack([]);
        setSelectedEventId(null);
      } catch (err) {
        setMapData(null);
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [projectId],
  );

  useEffect(() => {
    if (!loading && selectedMapId > 0) {
      void loadMap(selectedMapId);
    }
  }, [loading, selectedMapId, loadMap]);

  // Reload on external file-watcher refresh trigger
  const reloadEpoch = collab?.reloadEpoch ?? 0;
  useEffect(() => {
    if (reloadEpoch > 0) {
      void loadShared().then(() => {
        if (selectedMapId > 0) void loadMap(selectedMapId);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadEpoch]);

  // Load active tileset PNG bitmaps
  const activeTileset = useMemo(() => {
    if (!mapData) return null;
    const tid = Number(mapData.tilesetId ?? 1);
    return tilesets[tid] ?? null;
  }, [mapData, tilesets]);

  useEffect(() => {
    if (!activeTileset) {
      setBitmaps(new Array(9).fill(null));
      return;
    }
    let cancelled = false;
    const loaded: TilesetBitmaps = new Array(9).fill(null);
    let pending = 0;

    for (let i = 0; i < 9; i++) {
      const name = activeTileset.tilesetNames[i];
      if (!name) continue;
      pending++;
      const img = new Image();
      img.onload = () => {
        if (cancelled) return;
        loaded[i] = img;
        pending--;
        setBitmaps([...loaded]);
      };
      img.onerror = () => {
        pending--;
      };
      img.src = imgAssetUrl(projectId, 'tilesets', name);
    }
    if (pending === 0) setBitmaps(loaded);
    return () => {
      cancelled = true;
    };
  }, [projectId, activeTileset]);

  // Load parallax image if configured
  const parallaxName = String(mapData?.parallaxName ?? '');
  useEffect(() => {
    if (!parallaxName) {
      setParallaxImage(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) setParallaxImage(img);
    };
    img.src = imgAssetUrl(projectId, 'parallaxes', parallaxName);
    return () => {
      cancelled = true;
    };
  }, [projectId, parallaxName]);

  // Load character sheets referenced by map events
  const eventCharNames = useMemo(() => {
    const names = new Set<string>();
    for (const ev of mapData?.events ?? []) {
      const name = ev?.pages?.[0]?.image?.characterName;
      if (name) names.add(name);
    }
    return Array.from(names).sort().join('|');
  }, [mapData]);

  useEffect(() => {
    if (!eventCharNames) return;
    let cancelled = false;
    const nextMap = new Map(charImages);
    for (const name of eventCharNames.split('|')) {
      if (!name || nextMap.has(name)) continue;
      const img = new Image();
      img.onload = () => {
        if (cancelled) return;
        setCharImages((prev) => {
          const copy = new Map(prev);
          copy.set(name, img);
          return copy;
        });
      };
      img.src = imgAssetUrl(projectId, 'characters', name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, eventCharNames]);

  // Undo/Redo helpers
  const commitMapChange = useCallback(
    (next: MVMapData) => {
      if (!mapData) return;
      setUndoStack((prev) => {
        const copy = [...prev, mapData];
        if (copy.length > MAX_UNDO) copy.shift();
        return copy;
      });
      setRedoStack([]);
      if (mapYDocRef.current) {
        applyMapDataDiffToYDoc(mapYDocRef.current, mapData, next);
      }
      setMapData(next);
      setMapDirty(true);
      setMsg('');
    },
    [mapData, mapYDocRef],
  );

  const handleUndo = useCallback(() => {
    if (!mapData || undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, mapData]);
    if (mapYDocRef.current) {
      applyMapDataDiffToYDoc(mapYDocRef.current, mapData, prev);
    }
    setMapData(prev);
    setMapDirty(true);
  }, [mapData, undoStack, mapYDocRef]);

  const handleRedo = useCallback(() => {
    if (!mapData || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s, mapData]);
    if (mapYDocRef.current) {
      applyMapDataDiffToYDoc(mapYDocRef.current, mapData, next);
    }
    setMapData(next);
    setMapDirty(true);
  }, [mapData, redoStack, mapYDocRef]);

  // Keyboard shortcuts (Undo/Redo/Save + Modes/Tools/Grid/Zoom)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (canEdit && anyDirty && !saving) void handleSave();
        return;
      }
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          e.preventDefault();
          handleRedo();
        } else {
          e.preventDefault();
          handleUndo();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || editingEvent || propsOpen) return;

      switch (e.key.toLowerCase()) {
        case '1':
          setMode('map');
          if (paletteTab === 'R') setPaletteTab('A');
          break;
        case '2':
          setMode('event');
          break;
        case '3':
          setMode('region');
          setPaletteTab('R');
          break;
        case 'b':
          setTool('pen');
          break;
        case 'r':
          setTool('rect');
          break;
        case 'o':
          setTool('ellipse');
          break;
        case 'f':
          setTool('fill');
          break;
        case 'e':
          setTool('eraser');
          break;
        case 'i':
          setTool('eyedrop');
          break;
        case 'h':
          setTool('shadow');
          break;
        case 'g':
          setShowGrid((v) => !v);
          break;
        case '+':
        case '=':
          setZoom((z) => Math.min(2, Math.round((z + 0.25) * 100) / 100));
          break;
        case '-':
          setZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100));
          break;
        case '0':
          setZoom(1);
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Save all dirty files (Map, MapInfos, System)
  const handleSave = async () => {
    if (!mapData) return;
    setSaving(true);
    setError('');
    setMsg('');
    try {
      const savedNames: string[] = [];
      if (mapDirty) {
        const fname = mapFilename(selectedMapId);
        const norm = await apiRequestText(
          `/projects/${encodeURIComponent(projectId)}/data/${fname}`,
          { method: 'PUT', body: JSON.stringify(mapData) },
        );
        setMapData(JSON.parse(norm) as MVMapData);
        setOrigMapText(norm);
        setMapDirty(false);
        savedNames.push(fname);
      }
      if (mapInfosDirty) {
        const norm = await apiRequestText(
          `/projects/${encodeURIComponent(projectId)}/data/MapInfos.json`,
          { method: 'PUT', body: JSON.stringify(mapInfos) },
        );
        setMapInfos(JSON.parse(norm) as (MVMapInfo | null)[]);
        setMapInfosDirty(false);
        savedNames.push('MapInfos.json');
      }
      if (systemDirty && system) {
        const norm = await apiRequestText(
          `/projects/${encodeURIComponent(projectId)}/data/System.json`,
          { method: 'PUT', body: JSON.stringify(system) },
        );
        setSystem(JSON.parse(norm) as MVSystem);
        setSystemDirty(false);
        savedNames.push('System.json');
      }
      if (savedNames.length > 0) {
        setMsg(`${t('app.saved')}: ${savedNames.join(', ')}`);
        onSavedAny?.();
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleRevert = () => {
    if (origMapText) setMapData(JSON.parse(origMapText) as MVMapData);
    setMapDirty(false);
    setUndoStack([]);
    setRedoStack([]);
  };

  // Map CRUD
  const handleSelectMap = (id: number) => {
    if (id === selectedMapId) return;
    if (mapDirty && !window.confirm(t('workspace.data.discardPrompt'))) return;
    setSelectedMapId(id);
  };

  const handleNewMap = async (parentId: number) => {
    let nextId = 1;
    while (mapInfos[nextId]) nextId++;
    const name = window.prompt(t('map.newMapPrompt'), `Map${String(nextId).padStart(3, '0')}`);
    if (!name) return;

    const newInfo: MVMapInfo = {
      id: nextId,
      expanded: false,
      name: name.trim(),
      order: mapInfos.filter(Boolean).length + 1,
      parentId: mapInfos[parentId] ? parentId : 0,
      scrollX: 0,
      scrollY: 0,
    };
    const nextInfos = [...mapInfos];
    while (nextInfos.length <= nextId) nextInfos.push(null);
    nextInfos[nextId] = newInfo;

    const defaultMap = createDefaultMapData(17, 13, 1);
    try {
      await apiRequestText(
        `/projects/${encodeURIComponent(projectId)}/data/${mapFilename(nextId)}`,
        { method: 'PUT', body: JSON.stringify(defaultMap) },
      );
      await apiRequestText(
        `/projects/${encodeURIComponent(projectId)}/data/MapInfos.json`,
        { method: 'PUT', body: JSON.stringify(nextInfos) },
      );
      setMapInfos(nextInfos);
      setSelectedMapId(nextId);
      onSavedAny?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteMap = async (id: number) => {
    const info = mapInfos[id];
    if (!info) return;
    const hasKids = mapInfos.some((m) => m && m.parentId === id);
    if (hasKids) {
      setError(t('map.cannotDeleteParent'));
      return;
    }
    if (!window.confirm(t('map.confirmDeleteMap', { name: info.name }))) return;

    try {
      await apiRequest(`/projects/${encodeURIComponent(projectId)}/data/${mapFilename(id)}`, {
        method: 'DELETE',
      });
      const nextInfos = [...mapInfos];
      nextInfos[id] = null;
      while (nextInfos.length > 1 && nextInfos[nextInfos.length - 1] === null) nextInfos.pop();
      await apiRequestText(
        `/projects/${encodeURIComponent(projectId)}/data/MapInfos.json`,
        { method: 'PUT', body: JSON.stringify(nextInfos) },
      );
      setMapInfos(nextInfos);
      const fallback = nextInfos.find((m) => Boolean(m));
      if (fallback) setSelectedMapId(fallback.id);
      onSavedAny?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  // Event operations
  const upsertEvent = (ev: MVMapEvent) => {
    if (!mapData) return;
    const arr = mapData.events.length === 0 ? [null] : [...mapData.events];
    while (arr.length <= ev.id) arr.push(null);
    arr[ev.id] = ev;
    commitMapChange({ ...mapData, events: arr });
  };

  const createEventAt = (x: number, y: number, openModal = true) => {
    if (!mapData) return;
    const arr = mapData.events.length === 0 ? [null] : [...mapData.events];
    const nextId = arr.length;
    const ev = createDefaultMapEvent(nextId, x, y);
    arr.push(ev);
    commitMapChange({ ...mapData, events: arr });
    setSelectedEventId(nextId);
    if (openModal) setEditingEvent(ev);
  };

  const deleteEventById = (id: number) => {
    if (!mapData) return;
    const arr = [...mapData.events];
    arr[id] = null;
    while (arr.length > 1 && arr[arr.length - 1] === null) arr.pop();
    if (arr.length === 1 && arr[0] === null) arr.length = 0;
    commitMapChange({ ...mapData, events: arr });
    if (selectedEventId === id) setSelectedEventId(null);
  };

  const pasteEventAt = (x: number, y: number) => {
    if (!mapData || !clipboardEvent) return;
    const occupied = mapData.events.find((e) => e && e.x === x && e.y === y);
    if (occupied) {
      setError(t('map.tileOccupied'));
      return;
    }
    const arr = mapData.events.length === 0 ? [null] : [...mapData.events];
    const nextId = arr.length;
    const clone = JSON.parse(JSON.stringify(clipboardEvent)) as MVMapEvent;
    clone.id = nextId;
    clone.x = x;
    clone.y = y;
    arr.push(clone);
    commitMapChange({ ...mapData, events: arr });
    setSelectedEventId(nextId);
  };

  const setStartPosition = (target: 'player' | 'boat' | 'ship' | 'airship', x: number, y: number) => {
    if (!system) return;
    if (target === 'player') {
      setSystem({ ...system, startMapId: selectedMapId, startX: x, startY: y });
    } else {
      setSystem({
        ...system,
        [target]: { ...system[target], startMapId: selectedMapId, startX: x, startY: y },
      });
    }
    setSystemDirty(true);
    setMsg(t('map.startPosUpdated', { target }));
  };

  // Resizable splitter handlers
  const startVerticalResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = leftWidth;
    const onMove = (ev: PointerEvent) => {
      setLeftWidth(Math.max(200, Math.min(480, startW + (ev.clientX - startX))));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startHorizontalResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const container = leftPaneRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const onMove = (ev: PointerEvent) => {
      const pct = ((ev.clientY - rect.top) / rect.height) * 100;
      setPaletteHeightPct(Math.max(25, Math.min(80, pct)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const fullRefs = useMemo<EventReferenceData | null>(() => {
    if (!refDb) return null;
    const mapEvents = (mapData?.events ?? [])
      .filter((e): e is MVMapEvent => Boolean(e))
      .map((e) => ({ id: e.id, name: e.name }));
    return { projectId, system, mapInfos, tilesets, ...refDb, mapEvents };
  }, [projectId, system, mapInfos, tilesets, refDb, mapData]);

  const showLeftPane = showPalette || showMapTree;
  const activeMapInfo = mapInfos[selectedMapId] ?? null;

  if (loading) {
    return <div className="p-8 text-sm text-slate-400">{t('app.loading')}</div>;
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden" style={{ minHeight: '72vh' }}>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/90 px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          {/* Mode Switch */}
          <div className="flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs">
            <ModeBtn active={mode === 'map'} onClick={() => setMode('map')} title={t('map.modeMap')}>
              <MapIcon className="h-3.5 w-3.5" />
            </ModeBtn>
            <ModeBtn active={mode === 'event'} onClick={() => setMode('event')} title={t('map.modeEvent')}>
              <User className="h-3.5 w-3.5" />
            </ModeBtn>
            <ModeBtn
              active={mode === 'region'}
              onClick={() => {
                setMode('region');
                setPaletteTab('R');
              }}
              title={t('map.modeRegion')}
            >
              <Hash className="h-3.5 w-3.5" />
            </ModeBtn>
          </div>

          {/* Draw Tools */}
          {mode !== 'event' && (
            <div className="flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs">
              <ToolBtn active={tool === 'pen'} onClick={() => setTool('pen')} title={`${t('map.toolPen')} (B)`}>
                <Pencil className="h-3.5 w-3.5" />
              </ToolBtn>
              <ToolBtn active={tool === 'rect'} onClick={() => setTool('rect')} title={`${t('map.toolRect')} (R)`}>
                <Square className="h-3.5 w-3.5" />
              </ToolBtn>
              <ToolBtn active={tool === 'ellipse'} onClick={() => setTool('ellipse')} title={`${t('map.toolEllipse')} (O)`}>
                <Circle className="h-3.5 w-3.5" />
              </ToolBtn>
              <ToolBtn active={tool === 'fill'} onClick={() => setTool('fill')} title={`${t('map.toolFill')} (F)`}>
                <PaintBucket className="h-3.5 w-3.5" />
              </ToolBtn>
              <ToolBtn active={tool === 'eraser'} onClick={() => setTool('eraser')} title={`${t('map.toolEraser')} (E)`}>
                <Eraser className="h-3.5 w-3.5" />
              </ToolBtn>
              <ToolBtn active={tool === 'eyedrop'} onClick={() => setTool('eyedrop')} title={`${t('map.toolEyedrop')} (I)`}>
                <Pipette className="h-3.5 w-3.5" />
              </ToolBtn>
              {mode === 'map' && (
                <ToolBtn active={tool === 'shadow'} onClick={() => setTool('shadow')} title={`${t('map.toolShadow')} (H)`}>
                  <Contrast className="h-3.5 w-3.5" />
                </ToolBtn>
              )}
            </div>
          )}

          {/* Layer selector */}
          {mode === 'map' && (
            <select
              value={String(layer)}
              onChange={(e) => setLayer(e.target.value === 'auto' ? 'auto' : (Number(e.target.value) as 0 | 1 | 2 | 3))}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200 outline-none"
              title="Layer"
            >
              <option value="auto">Layer: Auto</option>
              <option value="0">L1 (Ground)</option>
              <option value="1">L2 (Overlay)</option>
              <option value="2">L3 (Upper 1)</option>
              <option value="3">L4 (Upper 2)</option>
            </select>
          )}

          {/* Undo / Redo */}
          <div className="flex items-center gap-0.5 rounded-lg border border-slate-700 bg-slate-950 p-0.5">
            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              title={`Undo (${undoStack.length})`}
              className="rounded p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-30"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={redoStack.length === 0}
              onClick={handleRedo}
              title={`Redo (${redoStack.length})`}
              className="rounded p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-30"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* View toggles */}
          <div className="flex items-center gap-0.5 rounded-lg border border-slate-700 bg-slate-950 p-0.5">
            <ToolBtn active={showGrid} onClick={() => setShowGrid((v) => !v)} title={t('map.toggleGrid')}>
              <Grid3X3 className="h-3.5 w-3.5" />
            </ToolBtn>
            <ToolBtn active={showRegions} onClick={() => setShowRegions((v) => !v)} title={t('map.toggleRegions')}>
              <Layers className="h-3.5 w-3.5" />
            </ToolBtn>
            <ToolBtn active={animateWater} onClick={() => setAnimateWater((v) => !v)} title={t('map.toggleAnim')}>
              <Play className="h-3.5 w-3.5" />
            </ToolBtn>
          </div>

          {/* Zoom */}
          <div className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-xs">
            <button type="button" onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100))} className="rounded p-1 text-slate-300 hover:bg-slate-800">
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="w-10 text-center font-mono text-[11px] text-slate-300">
              {Math.round(zoom * 100)}%
            </span>
            <button type="button" onClick={() => setZoom((z) => Math.min(2, Math.round((z + 0.25) * 100) / 100))} className="rounded p-1 text-slate-300 hover:bg-slate-800">
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Panel toggles */}
          <div className="flex items-center gap-1 text-[11px]">
            <button
              type="button"
              onClick={() => setShowPalette((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 ${
                showPalette ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300' : 'border-slate-700 bg-slate-950 text-slate-400'
              }`}
            >
              <PanelLeft className="h-3 w-3" />
              Tileset
            </button>
            <button
              type="button"
              onClick={() => setShowMapTree((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 ${
                showMapTree ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300' : 'border-slate-700 bg-slate-950 text-slate-400'
              }`}
            >
              <MapIcon className="h-3 w-3" />
              {t('events.maps')}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {anyDirty && <Badge variant="amber">{t('app.unsavedChanges')}</Badge>}
          {canEdit && mapDirty && (
            <button
              type="button"
              onClick={handleRevert}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t('db.revert')}
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              disabled={saving || !anyDirty}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? t('app.saving') : t('app.save')}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="border-b border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-300">
          {error}
        </div>
      )}
      {msg && (
        <div className="border-b border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300">
          {msg}
        </div>
      )}
      {activeDocKey && (
        <div className="empty:hidden px-3 pt-1.5">
          <SoftLockBanner file={activeDocKey} yjsEnabled />
        </div>
      )}

      {/* Resizable split workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {showLeftPane && (
          <>
            <div
              ref={leftPaneRef}
              style={{ width: leftWidth }}
              className="flex shrink-0 flex-col border-r border-slate-800 bg-slate-900"
            >
              {showPalette && (
                <div
                  style={{ height: showMapTree ? `${paletteHeightPct}%` : '100%' }}
                  className="min-h-0 overflow-hidden"
                >
                  <TilesetPalette
                    tab={paletteTab}
                    onTabChange={(nextTab) => {
                      setPaletteTab(nextTab);
                      if (nextTab === 'R') setMode('region');
                      else if (mode === 'region') setMode('map');
                    }}
                    bitmaps={bitmaps}
                    flags={activeTileset?.flags ?? []}
                    brush={brush}
                    onSelectBrush={setBrush}
                    regionId={regionId}
                    onSelectRegion={setRegionId}
                    animationFrame={animFrame}
                  />
                </div>
              )}

              {showPalette && showMapTree && (
                <div
                  onPointerDown={startHorizontalResize}
                  className="h-1.5 shrink-0 cursor-row-resize border-y border-slate-800 bg-slate-950 transition hover:bg-indigo-600/50"
                />
              )}

              {showMapTree && (
                <div className="min-h-0 flex-1 overflow-hidden">
                  <MapTreePanel
                    mapInfos={mapInfos}
                    selectedMapId={selectedMapId}
                    dirtyMapIds={mapDirty ? new Set([selectedMapId]) : new Set()}
                    canEdit={canEdit}
                    onSelectMap={handleSelectMap}
                    onNewMap={(parentId) => void handleNewMap(parentId)}
                    onEditProperties={() => setPropsOpen(true)}
                    onDeleteMap={(id) => void handleDeleteMap(id)}
                  />
                </div>
              )}
            </div>

            <div
              onPointerDown={startVerticalResize}
              className="w-1.5 shrink-0 cursor-col-resize border-r border-slate-800 bg-slate-950 transition hover:bg-indigo-600/50"
            />
          </>
        )}

        <div className="min-w-0 flex-1 overflow-hidden">
          {mapData ? (
            <MapCanvas
              mapId={selectedMapId}
              map={mapData}
              bitmaps={bitmaps}
              flags={activeTileset?.flags ?? []}
              parallaxImage={parallaxImage}
              characterImages={charImages}
              system={system}
              animationFrame={animFrame}
              zoom={zoom}
              showGrid={showGrid}
              showRegions={showRegions}
              mode={mode}
              tool={tool}
              layer={layer}
              brush={brush}
              regionId={regionId}
              selectedEventId={selectedEventId}
              canEdit={canEdit}
              onSelectEvent={setSelectedEventId}
              onOpenEvent={(x, y, ev) => {
                if (ev) setEditingEvent(ev);
                else if (canEdit) createEventAt(x, y, true);
              }}
              onMoveEvent={(id, x, y) => {
                const ev = mapData.events[id];
                if (!ev) return;
                upsertEvent({ ...ev, x, y });
              }}
              onCommitData={(nextData) => commitMapChange({ ...mapData, data: nextData })}
              onEyedrop={(val) => {
                if (mode === 'region') {
                  setRegionId(val);
                  setTool('pen');
                } else if (val > 0) {
                  setBrush([[val]]);
                  setTool('pen');
                }
              }}
              onContextMenuAt={(x, y, tileX, tileY, event) =>
                setCtxMenu({ x, y, tileX, tileY, event })
              }
              remoteCursors={remoteCursors}
              onHoverTile={(pos) => {
                if (!collab || !activeDocKey) return;
                collab.sendCursor(pos ? { file: activeDocKey, x: pos.x, y: pos.y, mode } : null);
              }}
              onZoomChange={setZoom}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-slate-500">
              {t('app.loading')}
            </div>
          )}
        </div>
      </div>

      {/* Right-click context menu */}
      {ctxMenu && (
        <MapContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          projectId={projectId}
          mapId={selectedMapId}
          tileX={ctxMenu.tileX}
          tileY={ctxMenu.tileY}
          mode={mode}
          event={ctxMenu.event}
          hasClipboard={clipboardEvent !== null}
          canEdit={canEdit}
          onClose={() => setCtxMenu(null)}
          onNewEvent={() => createEventAt(ctxMenu.tileX, ctxMenu.tileY, true)}
          onEditEvent={() => ctxMenu.event && setEditingEvent(ctxMenu.event)}
          onCopyEvent={() => ctxMenu.event && setClipboardEvent(JSON.parse(JSON.stringify(ctxMenu.event)))}
          onCutEvent={() => {
            if (!ctxMenu.event) return;
            setClipboardEvent(JSON.parse(JSON.stringify(ctxMenu.event)));
            deleteEventById(ctxMenu.event.id);
          }}
          onPasteEvent={() => pasteEventAt(ctxMenu.tileX, ctxMenu.tileY)}
          onDeleteEvent={() => ctxMenu.event && deleteEventById(ctxMenu.event.id)}
          onSetStartPos={(target) => setStartPosition(target, ctxMenu.tileX, ctxMenu.tileY)}
        />
      )}

      {/* Event editor modal (Phase 3 block editor) */}
      {editingEvent && fullRefs && (
        <EventEditModal
          event={editingEvent}
          refs={fullRefs}
          canEdit={canEdit}
          onClose={() => setEditingEvent(null)}
          onSave={(nextEv) => {
            upsertEvent(nextEv);
            setEditingEvent(null);
          }}
        />
      )}

      {/* Map properties modal */}
      {propsOpen && activeMapInfo && mapData && (
        <MapPropertiesModal
          projectId={projectId}
          mapInfo={activeMapInfo}
          map={mapData}
          tilesets={tilesets}
          onClose={() => setPropsOpen(false)}
          onSave={(nextInfo, nextMap) => {
            const nextInfos = [...mapInfos];
            nextInfos[nextInfo.id] = nextInfo;
            setMapInfos(nextInfos);
            setMapInfosDirty(true);
            commitMapChange(nextMap);
            setPropsOpen(false);
          }}
        />
      )}
    </div>
  );
}

function ModeBtn({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`rounded-md p-1.5 transition ${
        active ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
      }`}
    >
      {children}
    </button>
  );
}

function ToolBtn({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`rounded-md p-1.5 transition ${
        active ? 'bg-slate-700 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
      }`}
    >
      {children}
    </button>
  );
}
