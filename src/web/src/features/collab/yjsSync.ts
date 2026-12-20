import * as Y from 'yjs';
import type { MVMapData, MVMapEvent } from '../events/types';

// --- Map CRDT (data/MapXXX.json) ---

export function seedMapYDoc(doc: Y.Doc, map: MVMapData): void {
  doc.transact(() => {
    const meta = doc.getMap<unknown>('meta');
    const tiles = doc.getMap<number>('tiles');
    const events = doc.getMap<string>('events');

    const { data, events: evList, ...rest } = map;
    for (const [k, v] of Object.entries(rest)) {
      meta.set(k, structuredClone(v));
    }
    meta.set('dataLength', data.length);
    meta.set('eventLength', evList.length);

    tiles.clear();
    for (let i = 0; i < data.length; i++) {
      if (data[i] !== 0) {
        tiles.set(String(i), data[i]);
      }
    }

    events.clear();
    for (let i = 1; i < evList.length; i++) {
      const ev = evList[i];
      if (ev) {
        events.set(String(ev.id), JSON.stringify(ev));
      }
    }
  }, 'seed');
}

export function applyMapDataDiffToYDoc(doc: Y.Doc, prev: MVMapData | null, next: MVMapData): void {
  if (!prev) {
    seedMapYDoc(doc, next);
    return;
  }
  doc.transact(() => {
    const meta = doc.getMap<unknown>('meta');
    const tiles = doc.getMap<number>('tiles');
    const events = doc.getMap<string>('events');

    // Meta properties
    const { data: prevData, events: prevEvents, ...prevMeta } = prev;
    const { data: nextData, events: nextEvents, ...nextMeta } = next;
    for (const [k, v] of Object.entries(nextMeta)) {
      if (JSON.stringify((prevMeta as Record<string, unknown>)[k]) !== JSON.stringify(v)) {
        meta.set(k, structuredClone(v));
      }
    }

    // Tile data diff (only touch changed indices so concurrent strokes merge cleanly!)
    if (prevData.length !== nextData.length) {
      meta.set('dataLength', nextData.length);
      // Full rewrite on map resize
      const maxLen = Math.max(prevData.length, nextData.length);
      for (let i = 0; i < maxLen; i++) {
        if (i >= nextData.length) {
          tiles.delete(String(i));
        } else if (nextData[i] !== 0) {
          tiles.set(String(i), nextData[i]);
        } else {
          tiles.delete(String(i));
        }
      }
    } else {
      for (let i = 0; i < nextData.length; i++) {
        if (prevData[i] !== nextData[i]) {
          if (nextData[i] === 0) {
            tiles.delete(String(i));
          } else {
            tiles.set(String(i), nextData[i]);
          }
        }
      }
    }

    // Events diff (keyed by event id)
    if (prevEvents.length !== nextEvents.length) {
      meta.set('eventLength', nextEvents.length);
    }
    const prevIds = new Map<string, string>();
    for (const ev of prevEvents) {
      if (ev) prevIds.set(String(ev.id), JSON.stringify(ev));
    }
    const seen = new Set<string>();
    for (const ev of nextEvents) {
      if (!ev) continue;
      const id = String(ev.id);
      seen.add(id);
      const ser = JSON.stringify(ev);
      if (prevIds.get(id) !== ser) {
        events.set(id, ser);
      }
    }
    for (const oldId of prevIds.keys()) {
      if (!seen.has(oldId)) {
        events.delete(oldId);
      }
    }
  }, 'local');
}

export function readMapDataFromYDoc(doc: Y.Doc, fallback: MVMapData): MVMapData {
  const meta = doc.getMap<unknown>('meta');
  const tiles = doc.getMap<number>('tiles');
  const events = doc.getMap<string>('events');

  if (meta.size === 0 && tiles.size === 0 && events.size === 0) {
    return fallback;
  }

  const out: Record<string, unknown> = { ...fallback };
  for (const [k, v] of meta.entries()) {
    if (k === 'dataLength' || k === 'eventLength') continue;
    out[k] = structuredClone(v);
  }

  const width = Number(out.width ?? fallback.width);
  const height = Number(out.height ?? fallback.height);
  const expectedLen = Number(meta.get('dataLength') ?? width * height * 6);
  const data = new Array<number>(expectedLen).fill(0);
  tiles.forEach((val, key) => {
    const idx = Number(key);
    if (Number.isInteger(idx) && idx >= 0 && idx < data.length) {
      data[idx] = val;
    }
  });
  out.data = data;

  let maxEventId = 0;
  const parsedEvents: MVMapEvent[] = [];
  events.forEach((jsonStr) => {
    try {
      const ev = JSON.parse(jsonStr) as MVMapEvent;
      if (ev && typeof ev.id === 'number') {
        parsedEvents.push(ev);
        if (ev.id > maxEventId) maxEventId = ev.id;
      }
    } catch {
      // ignore malformed entry
    }
  });
  if (parsedEvents.length === 0) {
    out.events = [];
  } else {
    const len = Math.max(Number(meta.get('eventLength') ?? 0), maxEventId + 1);
    const evArr: (MVMapEvent | null)[] = new Array<MVMapEvent | null>(len).fill(null);
    for (const ev of parsedEvents) {
      evArr[ev.id] = ev;
    }
    out.events = evArr;
  }

  return out as unknown as MVMapData;
}

// --- Database Array CRDT (Actors.json .. CommonEvents.json) ---

export function seedDbArrayYDoc(doc: Y.Doc, arr: (unknown | null)[]): void {
  doc.transact(() => {
    const meta = doc.getMap<number>('meta');
    const entries = doc.getMap<string>('entries');
    meta.set('length', arr.length);
    entries.clear();
    for (let i = 1; i < arr.length; i++) {
      const item = arr[i];
      if (item !== null && item !== undefined) {
        entries.set(String(i), JSON.stringify(item));
      }
    }
  }, 'seed');
}

export function applyDbArrayDiffToYDoc(
  doc: Y.Doc,
  prev: (unknown | null)[] | null,
  next: (unknown | null)[],
): void {
  if (!prev) {
    seedDbArrayYDoc(doc, next);
    return;
  }
  doc.transact(() => {
    const meta = doc.getMap<number>('meta');
    const entries = doc.getMap<string>('entries');
    if (prev.length !== next.length) {
      meta.set('length', next.length);
    }
    const maxLen = Math.max(prev.length, next.length);
    for (let i = 1; i < maxLen; i++) {
      const pVal = i < prev.length && prev[i] != null ? JSON.stringify(prev[i]) : null;
      const nVal = i < next.length && next[i] != null ? JSON.stringify(next[i]) : null;
      if (pVal !== nVal) {
        if (nVal === null) {
          entries.delete(String(i));
        } else {
          entries.set(String(i), nVal);
        }
      }
    }
  }, 'local');
}

export function readDbArrayFromYDoc<T>(doc: Y.Doc, fallback: (T | null)[]): (T | null)[] {
  const meta = doc.getMap<number>('meta');
  const entries = doc.getMap<string>('entries');
  if (meta.size === 0 && entries.size === 0) {
    return fallback;
  }
  let maxIdx = 0;
  const parsed: [number, T][] = [];
  entries.forEach((jsonStr, key) => {
    const idx = Number(key);
    if (!Number.isInteger(idx) || idx <= 0) return;
    try {
      parsed.push([idx, JSON.parse(jsonStr) as T]);
      if (idx > maxIdx) maxIdx = idx;
    } catch {
      // ignore
    }
  });
  const len = Math.max(meta.get('length') ?? 0, maxIdx + 1, 1);
  const out: (T | null)[] = new Array<T | null>(len).fill(null);
  for (const [idx, val] of parsed) {
    if (idx < out.length) out[idx] = val;
  }
  return out;
}

// --- Database Object CRDT (System.json) ---

export function seedDbObjectYDoc(doc: Y.Doc, obj: Record<string, unknown>): void {
  doc.transact(() => {
    const fields = doc.getMap<string>('fields');
    fields.clear();
    for (const [k, v] of Object.entries(obj)) {
      fields.set(k, JSON.stringify(v));
    }
  }, 'seed');
}

export function applyDbObjectDiffToYDoc(
  doc: Y.Doc,
  prev: Record<string, unknown> | null,
  next: Record<string, unknown>,
): void {
  if (!prev) {
    seedDbObjectYDoc(doc, next);
    return;
  }
  doc.transact(() => {
    const fields = doc.getMap<string>('fields');
    const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
    for (const k of keys) {
      if (!(k in next)) {
        fields.delete(k);
        continue;
      }
      const pSer = k in prev ? JSON.stringify(prev[k]) : undefined;
      const nSer = JSON.stringify(next[k]);
      if (pSer !== nSer) {
        fields.set(k, nSer);
      }
    }
  }, 'local');
}

export function readDbObjectFromYDoc<T extends Record<string, unknown>>(doc: Y.Doc, fallback: T): T {
  const fields = doc.getMap<string>('fields');
  if (fields.size === 0) {
    return fallback;
  }
  const out: Record<string, unknown> = { ...fallback };
  fields.forEach((jsonStr, key) => {
    try {
      out[key] = JSON.parse(jsonStr);
    } catch {
      // ignore
    }
  });
  return out as T;
}

// --- Base64 helpers (safe for large Uint8Arrays) ---

export function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}
