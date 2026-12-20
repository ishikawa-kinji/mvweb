import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { base64ToUint8, uint8ToBase64 } from './yjsSync';

export interface CursorPos {
  file: string;
  x: number;
  y: number;
  mode?: string;
}

export interface PresenceUser {
  clientId: string;
  userId: number;
  username: string;
  displayName: string;
  role: string;
  color: string;
  activeTab: string;
  activeFile: string;
  editing: boolean;
  cursor?: CursorPos;
}

export interface YjsRoomEvent {
  type: 'sync' | 'update' | 'file_saved';
  docKey: string;
  updates?: Uint8Array[];
  update?: Uint8Array;
  isSeeder?: boolean;
  savedBy?: string;
}

interface WireMsg {
  type: string;
  clientId?: string;
  selfClientId?: string;
  users?: PresenceUser[];
  activeTab?: string;
  activeFile?: string;
  editing?: boolean;
  cursor?: CursorPos | null;
  docKey?: string;
  update?: string;
  updates?: string[];
  isSeeder?: boolean;
  files?: string[];
  savedBy?: string;
  commitHash?: string;
  message?: string;
}

export interface CollabToastItem {
  id: number;
  kind: 'save' | 'autocommit';
  text: string;
}

interface CollabContextValue {
  connected: boolean;
  selfClientId: string;
  users: PresenceUser[];
  externalChanges: string[];
  reloadEpoch: number;
  lastAutoCommit: { hash: string; message: string; at: number } | null;
  toast: CollabToastItem | null;
  dismissToast: () => void;
  setPresence: (patch: { activeTab?: string; activeFile?: string; editing?: boolean }) => void;
  sendCursor: (cursor: CursorPos | null) => void;
  getPeersOnFile: (file: string) => PresenceUser[];
  getEditingPeersOnFile: (file: string) => PresenceUser[];
  getRemoteCursorsForFile: (file: string) => { user: PresenceUser; cursor: CursorPos }[];
  clearExternalChanges: () => void;
  triggerGlobalReload: () => void;
  subscribeYjsRoom: (docKey: string, handler: (ev: YjsRoomEvent) => void) => () => void;
  sendYjsUpdate: (docKey: string, update: Uint8Array) => void;
}

const CollabContext = createContext<CollabContextValue | null>(null);

export function CollabProvider({
  projectId,
  canEdit,
  onGitChanged,
  children,
}: {
  projectId: string;
  canEdit: boolean;
  onGitChanged: () => void;
  children: ReactNode;
}) {
  const [connected, setConnected] = useState(false);
  const [selfClientId, setSelfClientId] = useState('');
  const [users, setUsers] = useState<PresenceUser[]>([]);
  const [cursors, setCursors] = useState<Map<string, CursorPos>>(() => new Map());
  const [externalChanges, setExternalChanges] = useState<string[]>([]);
  const [reloadEpoch, setReloadEpoch] = useState(0);
  const [lastAutoCommit, setLastAutoCommit] = useState<{
    hash: string;
    message: string;
    at: number;
  } | null>(null);
  const [toast, setToast] = useState<CollabToastItem | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const pushToast = useCallback((kind: 'save' | 'autocommit', text: string) => {
    setToast({ id: Date.now(), kind, text });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 4500);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const wsRef = useRef<WebSocket | null>(null);
  const presenceRef = useRef<{ activeTab: string; activeFile: string; editing: boolean }>({
    activeTab: 'overview',
    activeFile: '',
    editing: false,
  });
  const roomHandlersRef = useRef<Map<string, Set<(ev: YjsRoomEvent) => void>>>(new Map());
  const lastCursorSentRef = useRef<number>(0);
  const onGitChangedRef = useRef(onGitChanged);
  onGitChangedRef.current = onGitChanged;
  const canEditRef = useRef(canEdit);
  canEditRef.current = canEdit;

  const sendRaw = useCallback((msg: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  useEffect(() => {
    if (!projectId) return;
    let disposed = false;
    let reconnectTimer: number | null = null;
    let attempt = 0;

    const connect = () => {
      if (disposed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/api/v1/projects/${encodeURIComponent(projectId)}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        attempt = 0;
        setConnected(true);
        // Re-announce current presence & re-join active Yjs rooms after reconnect.
        ws.send(JSON.stringify({ type: 'presence_update', ...presenceRef.current }));
        for (const docKey of roomHandlersRef.current.keys()) {
          ws.send(JSON.stringify({ type: 'yjs_join', docKey }));
        }
      };

      ws.onmessage = (ev) => {
        let msg: WireMsg;
        try {
          msg = JSON.parse(String(ev.data)) as WireMsg;
        } catch {
          return;
        }
        switch (msg.type) {
          case 'welcome':
            if (msg.selfClientId) setSelfClientId(msg.selfClientId);
            if (msg.users) setUsers(msg.users);
            break;
          case 'presence':
            if (msg.users) {
              setUsers(msg.users);
              // Keep cursor map pruned to currently connected clients
              setCursors((prev) => {
                const liveIds = new Set(msg.users!.map((u) => u.clientId));
                let changed = false;
                const next = new Map(prev);
                for (const id of next.keys()) {
                  if (!liveIds.has(id)) {
                    next.delete(id);
                    changed = true;
                  }
                }
                for (const u of msg.users!) {
                  if (u.cursor) {
                    next.set(u.clientId, u.cursor);
                    changed = true;
                  } else if (next.has(u.clientId)) {
                    next.delete(u.clientId);
                    changed = true;
                  }
                }
                return changed ? next : prev;
              });
            }
            break;
          case 'cursor':
            if (msg.clientId) {
              setCursors((prev) => {
                const next = new Map(prev);
                if (msg.cursor) next.set(msg.clientId!, msg.cursor);
                else next.delete(msg.clientId!);
                return next;
              });
            }
            break;
          case 'yjs_sync':
            if (msg.docKey) {
              const handlers = roomHandlersRef.current.get(msg.docKey);
              if (handlers && handlers.size > 0) {
                const updates = (msg.updates ?? []).map((u) => base64ToUint8(u));
                for (const h of handlers) {
                  h({
                    type: 'sync',
                    docKey: msg.docKey,
                    updates,
                    isSeeder: Boolean(msg.isSeeder),
                  });
                }
              }
            }
            break;
          case 'yjs_update':
            if (msg.docKey && msg.update) {
              const handlers = roomHandlersRef.current.get(msg.docKey);
              if (handlers && handlers.size > 0) {
                const update = base64ToUint8(msg.update);
                for (const h of handlers) {
                  h({ type: 'update', docKey: msg.docKey, update });
                }
              }
            }
            break;
          case 'file_saved':
            if (msg.activeFile) {
              const handlers = roomHandlersRef.current.get(msg.activeFile);
              if (handlers) {
                for (const h of handlers) {
                  h({
                    type: 'file_saved',
                    docKey: msg.activeFile,
                    savedBy: msg.savedBy,
                  });
                }
              }
              const who = msg.savedBy || 'Collaborator';
              pushToast('save', `${who} saved ${msg.activeFile}`);
            }
            onGitChangedRef.current();
            break;
          case 'external_change':
            if (msg.files && msg.files.length > 0) {
              setExternalChanges((prev) => {
                const set = new Set([...prev, ...msg.files!]);
                return Array.from(set).sort();
              });
              onGitChangedRef.current();
            }
            break;
          case 'autocommit':
            if (msg.commitHash) {
              setLastAutoCommit({
                hash: msg.commitHash,
                message: msg.message ?? 'Auto-commit',
                at: Date.now(),
              });
              pushToast('autocommit', `Auto-commit ${msg.commitHash}`);
              onGitChangedRef.current();
            }
            break;
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        setConnected(false);
        if (disposed) return;
        const delays = [1000, 2000, 5000];
        const delay = delays[Math.min(attempt, delays.length - 1)];
        attempt += 1;
        reconnectTimer = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        // onclose handles reconnect
      };
    };

    connect();
    return () => {
      disposed = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setConnected(false);
    };
  }, [projectId]);

  const setPresence = useCallback(
    (patch: { activeTab?: string; activeFile?: string; editing?: boolean }) => {
      const next = {
        activeTab: patch.activeTab ?? presenceRef.current.activeTab,
        activeFile: patch.activeFile ?? presenceRef.current.activeFile,
        editing: patch.editing ?? presenceRef.current.editing,
      };
      if (
        next.activeTab === presenceRef.current.activeTab &&
        next.activeFile === presenceRef.current.activeFile &&
        next.editing === presenceRef.current.editing
      ) {
        return;
      }
      presenceRef.current = next;
      sendRaw({ type: 'presence_update', ...next });
    },
    [sendRaw],
  );

  const sendCursor = useCallback(
    (cursor: CursorPos | null) => {
      const now = performance.now();
      if (cursor !== null && now - lastCursorSentRef.current < 45) return;
      lastCursorSentRef.current = now;
      sendRaw({ type: 'cursor', cursor });
    },
    [sendRaw],
  );

  const getPeersOnFile = useCallback(
    (file: string) => {
      if (!file) return [];
      return users.filter((u) => u.clientId !== selfClientId && u.activeFile === file);
    },
    [users, selfClientId],
  );

  const getEditingPeersOnFile = useCallback(
    (file: string) => {
      if (!file) return [];
      return users.filter((u) => u.clientId !== selfClientId && u.activeFile === file && u.editing);
    },
    [users, selfClientId],
  );

  const getRemoteCursorsForFile = useCallback(
    (file: string) => {
      if (!file) return [];
      const out: { user: PresenceUser; cursor: CursorPos }[] = [];
      for (const u of users) {
        if (u.clientId === selfClientId) continue;
        const c = cursors.get(u.clientId);
        if (c && c.file === file) {
          out.push({ user: u, cursor: c });
        }
      }
      return out;
    },
    [users, selfClientId, cursors],
  );

  const subscribeYjsRoom = useCallback(
    (docKey: string, handler: (ev: YjsRoomEvent) => void) => {
      if (!docKey) return () => {};
      let set = roomHandlersRef.current.get(docKey);
      const isFirst = !set || set.size === 0;
      if (!set) {
        set = new Set();
        roomHandlersRef.current.set(docKey, set);
      }
      set.add(handler);
      if (isFirst) {
        sendRaw({ type: 'yjs_join', docKey });
      }

      return () => {
        const cur = roomHandlersRef.current.get(docKey);
        if (!cur) return;
        cur.delete(handler);
        if (cur.size === 0) {
          roomHandlersRef.current.delete(docKey);
          sendRaw({ type: 'yjs_leave', docKey });
        }
      };
    },
    [sendRaw],
  );

  const sendYjsUpdate = useCallback(
    (docKey: string, update: Uint8Array) => {
      if (!canEditRef.current || !docKey || update.length === 0) return;
      sendRaw({
        type: 'yjs_update',
        docKey,
        update: uint8ToBase64(update),
      });
    },
    [sendRaw],
  );

  const clearExternalChanges = useCallback(() => {
    setExternalChanges([]);
  }, []);

  const triggerGlobalReload = useCallback(() => {
    setExternalChanges([]);
    setReloadEpoch((e) => e + 1);
  }, []);

  const value = useMemo<CollabContextValue>(
    () => ({
      connected,
      selfClientId,
      users,
      externalChanges,
      reloadEpoch,
      lastAutoCommit,
      toast,
      dismissToast,
      setPresence,
      sendCursor,
      getPeersOnFile,
      getEditingPeersOnFile,
      getRemoteCursorsForFile,
      clearExternalChanges,
      triggerGlobalReload,
      subscribeYjsRoom,
      sendYjsUpdate,
    }),
    [
      connected,
      selfClientId,
      users,
      externalChanges,
      reloadEpoch,
      lastAutoCommit,
      toast,
      dismissToast,
      setPresence,
      sendCursor,
      getPeersOnFile,
      getEditingPeersOnFile,
      getRemoteCursorsForFile,
      clearExternalChanges,
      triggerGlobalReload,
      subscribeYjsRoom,
      sendYjsUpdate,
    ],
  );

  return <CollabContext.Provider value={value}>{children}</CollabContext.Provider>;
}

export function useCollab() {
  return useContext(CollabContext);
}
