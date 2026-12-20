import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { apiRequestText, ApiError } from '../../api/client';
import { useCollab } from '../collab/CollabContext';
import { useYjsDoc } from '../collab/useYjsDoc';
import {
  applyDbArrayDiffToYDoc,
  applyDbObjectDiffToYDoc,
  readDbArrayFromYDoc,
  readDbObjectFromYDoc,
  seedDbArrayYDoc,
  seedDbObjectYDoc,
} from '../collab/yjsSync';
import {
  ALL_DATABASE_FILES,
  type DatabaseFileKey,
  type DatabaseStateMap,
  type MVMapInfo,
} from './types';

interface DatabaseContextValue {
  projectId: string;
  canEdit: boolean;
  loading: boolean;
  error: string;
  savingFile: DatabaseFileKey | 'all' | null;
  data: DatabaseStateMap | null;
  mapInfos: (MVMapInfo | null)[];
  dirtyFiles: Set<DatabaseFileKey>;
  lastSavedMsg: string;
  activeFile: DatabaseFileKey;
  setActiveFile: (file: DatabaseFileKey) => void;
  clearMessage: () => void;
  updateFile: <K extends DatabaseFileKey>(file: K, next: DatabaseStateMap[K]) => void;
  saveFile: (file: DatabaseFileKey) => Promise<boolean>;
  saveAllDirty: () => Promise<boolean>;
  revertFile: (file: DatabaseFileKey) => void;
  reloadAll: () => Promise<void>;
}

const DatabaseContext = createContext<DatabaseContextValue | null>(null);

export function DatabaseProvider({
  projectId,
  canEdit,
  onSavedAny,
  children,
}: {
  projectId: string;
  canEdit: boolean;
  onSavedAny?: () => void;
  children: ReactNode;
}) {
  const collab = useCollab();
  const [data, setData] = useState<DatabaseStateMap | null>(null);
  const dataRef = useRef<DatabaseStateMap | null>(null);
  dataRef.current = data;
  const [activeFile, setActiveFile] = useState<DatabaseFileKey>('Actors.json');
  const activeFileRef = useRef<DatabaseFileKey>(activeFile);
  activeFileRef.current = activeFile;
  const [originals, setOriginals] = useState<Partial<Record<DatabaseFileKey, string>>>({});
  const [dirtyFiles, setDirtyFiles] = useState<Set<DatabaseFileKey>>(new Set());
  const [mapInfos, setMapInfos] = useState<(MVMapInfo | null)[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingFile, setSavingFile] = useState<DatabaseFileKey | 'all' | null>(null);
  const [lastSavedMsg, setLastSavedMsg] = useState('');

  useEffect(() => {
    collab?.setPresence({
      activeTab: 'database',
      activeFile: `data/${activeFile}`,
      editing: dirtyFiles.has(activeFile),
    });
  }, [collab, activeFile, dirtyFiles]);

  const { docRef: yDocRef, trySeed: trySeedDb } = useYjsDoc({
    docKey: loading ? null : `data/${activeFile}`,
    canEdit,
    onSeed: (doc) => {
      const cur = dataRef.current;
      if (!cur) return;
      const file = activeFileRef.current;
      const val = cur[file];
      if (Array.isArray(val)) seedDbArrayYDoc(doc, val);
      else if (val && typeof val === 'object') seedDbObjectYDoc(doc, val as unknown as Record<string, unknown>);
    },
    onRemoteChange: (doc) => {
      const cur = dataRef.current;
      if (!cur) return;
      const file = activeFileRef.current;
      const val = cur[file];
      const merged = Array.isArray(val)
        ? readDbArrayFromYDoc<unknown>(doc, val as (unknown | null)[])
        : readDbObjectFromYDoc(doc, val as unknown as Record<string, unknown>);
      setData((prev) => (prev ? { ...prev, [file]: merged } : prev));
      setDirtyFiles((prev) => {
        if (prev.has(file)) return prev;
        const copy = new Set(prev);
        copy.add(file);
        return copy;
      });
    },
    onFileSaved: (savedBy) => {
      const file = activeFileRef.current;
      const cur = dataRef.current;
      if (cur && cur[file] !== undefined) {
        setOriginals((prev) => ({ ...prev, [file]: JSON.stringify(cur[file]) }));
      }
      setDirtyFiles((prev) => {
        if (!prev.has(file)) return prev;
        const copy = new Set(prev);
        copy.delete(file);
        return copy;
      });
      setLastSavedMsg(savedBy ? `${file} (${savedBy})` : file);
    },
  });

  useEffect(() => {
    if (!data || loading) return;
    const val = data[activeFile];
    trySeedDb((doc) => {
      if (Array.isArray(val)) seedDbArrayYDoc(doc, val);
      else if (val && typeof val === 'object') seedDbObjectYDoc(doc, val as unknown as Record<string, unknown>);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data !== null, loading, activeFile]);

  const reloadEpoch = collab?.reloadEpoch ?? 0;
  useEffect(() => {
    if (reloadEpoch > 0) {
      void reloadAll();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadEpoch]);

  const reloadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const entries = await Promise.all(
        ALL_DATABASE_FILES.map(async (file) => {
          const text = await apiRequestText(
            `/projects/${encodeURIComponent(projectId)}/data/${encodeURIComponent(file)}`,
          );
          return [file, text, JSON.parse(text)] as const;
        }),
      );

      let loadedMaps: (MVMapInfo | null)[] = [];
      try {
        const mapsText = await apiRequestText(
          `/projects/${encodeURIComponent(projectId)}/data/MapInfos.json`,
        );
        loadedMaps = JSON.parse(mapsText) as (MVMapInfo | null)[];
      } catch {
        // MapInfos optional if missing
      }

      const nextData: Record<string, unknown> = {};
      const nextOrig: Partial<Record<DatabaseFileKey, string>> = {};
      for (const [file, text, parsed] of entries) {
        nextData[file] = parsed;
        nextOrig[file] = text;
      }

      setData(nextData as unknown as DatabaseStateMap);
      setOriginals(nextOrig);
      setMapInfos(loadedMaps);
      setDirtyFiles(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void reloadAll();
  }, [reloadAll]);

  const updateFile = useCallback(
    <K extends DatabaseFileKey>(file: K, next: DatabaseStateMap[K]) => {
      const prevVal = dataRef.current?.[file];
      if (file === activeFileRef.current && yDocRef.current && prevVal !== undefined) {
        if (Array.isArray(prevVal) && Array.isArray(next)) {
          applyDbArrayDiffToYDoc(yDocRef.current, prevVal, next);
        } else if (
          prevVal &&
          next &&
          typeof prevVal === 'object' &&
          typeof next === 'object' &&
          !Array.isArray(next)
        ) {
          applyDbObjectDiffToYDoc(
            yDocRef.current,
            prevVal as unknown as Record<string, unknown>,
            next as unknown as Record<string, unknown>,
          );
        }
      }
      setData((prev) => (prev ? { ...prev, [file]: next } : prev));
      setDirtyFiles((prev) => {
        if (prev.has(file)) return prev;
        const copy = new Set(prev);
        copy.add(file);
        return copy;
      });
      setLastSavedMsg('');
    },
    [yDocRef],
  );

  const saveFile = useCallback(
    async (file: DatabaseFileKey): Promise<boolean> => {
      if (!data) return false;
      setSavingFile(file);
      setError('');
      try {
        const payload = JSON.stringify(data[file]);
        const normalized = await apiRequestText(
          `/projects/${encodeURIComponent(projectId)}/data/${encodeURIComponent(file)}`,
          {
            method: 'PUT',
            body: payload,
          },
        );
        setOriginals((prev) => ({ ...prev, [file]: normalized }));
        setData((prev) => (prev ? { ...prev, [file]: JSON.parse(normalized) } : prev));
        setDirtyFiles((prev) => {
          const copy = new Set(prev);
          copy.delete(file);
          return copy;
        });
        setLastSavedMsg(file);
        onSavedAny?.();
        return true;
      } catch (err) {
        setError(err instanceof ApiError ? err.message : String(err));
        return false;
      } finally {
        setSavingFile(null);
      }
    },
    [data, projectId, onSavedAny],
  );

  const saveAllDirty = useCallback(async (): Promise<boolean> => {
    if (!data || dirtyFiles.size === 0) return true;
    setSavingFile('all');
    setError('');
    try {
      const files = Array.from(dirtyFiles);
      const nextOrig = { ...originals };
      const nextData = { ...data } as Record<string, unknown>;
      for (const file of files) {
        const payload = JSON.stringify(data[file]);
        const normalized = await apiRequestText(
          `/projects/${encodeURIComponent(projectId)}/data/${encodeURIComponent(file)}`,
          {
            method: 'PUT',
            body: payload,
          },
        );
        nextOrig[file] = normalized;
        nextData[file] = JSON.parse(normalized);
      }
      setOriginals(nextOrig);
      setData(nextData as unknown as DatabaseStateMap);
      setDirtyFiles(new Set());
      setLastSavedMsg(`${files.length} files`);
      onSavedAny?.();
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : String(err));
      return false;
    } finally {
      setSavingFile(null);
    }
  }, [data, dirtyFiles, originals, projectId, onSavedAny]);

  const revertFile = useCallback(
    (file: DatabaseFileKey) => {
      const origText = originals[file];
      if (!origText) return;
      setData((prev) => (prev ? { ...prev, [file]: JSON.parse(origText) } : prev));
      setDirtyFiles((prev) => {
        const copy = new Set(prev);
        copy.delete(file);
        return copy;
      });
    },
    [originals],
  );

  return (
    <DatabaseContext.Provider
      value={{
        projectId,
        canEdit,
        loading,
        error,
        savingFile,
        data,
        mapInfos,
        dirtyFiles,
        lastSavedMsg,
        activeFile,
        setActiveFile,
        clearMessage: () => setLastSavedMsg(''),
        updateFile,
        saveFile,
        saveAllDirty,
        revertFile,
        reloadAll,
      }}
    >
      {children}
    </DatabaseContext.Provider>
  );
}

export function useDatabase() {
  const ctx = useContext(DatabaseContext);
  if (!ctx) throw new Error('useDatabase must be used within DatabaseProvider');
  return ctx;
}
