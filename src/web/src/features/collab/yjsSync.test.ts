import { describe, expect, test } from 'bun:test';
import * as Y from 'yjs';
import type { MVMapData, MVMapEvent } from '../events/types';
import {
  applyDbArrayDiffToYDoc,
  applyDbObjectDiffToYDoc,
  applyMapDataDiffToYDoc,
  base64ToUint8,
  readDbArrayFromYDoc,
  readDbObjectFromYDoc,
  readMapDataFromYDoc,
  seedDbArrayYDoc,
  seedDbObjectYDoc,
  seedMapYDoc,
  uint8ToBase64,
} from './yjsSync';

function makeMap(): MVMapData {
  return {
    autoplayBgm: false,
    autoplayBgs: false,
    battleback1Name: '',
    battleback2Name: '',
    bgm: { name: '', pan: 0, pitch: 100, volume: 90 },
    bgs: { name: '', pan: 0, pitch: 100, volume: 90 },
    disableDashing: false,
    displayName: 'Village',
    encounterList: [],
    encounterStep: 30,
    height: 4,
    note: '',
    parallaxLoopX: false,
    parallaxLoopY: false,
    parallaxName: '',
    parallaxShow: true,
    parallaxSx: 0,
    parallaxSy: 0,
    scrollType: 0,
    specifyBattleback: false,
    tilesetId: 1,
    width: 4,
    data: new Array<number>(4 * 4 * 6).fill(0),
    events: [
      null,
      { id: 1, name: 'EV001', note: '', x: 1, y: 1, pages: [] },
      { id: 2, name: 'EV002', note: '', x: 2, y: 2, pages: [] },
    ],
  };
}

describe('Yjs CRDT sync adapters', () => {
  test('merges concurrent map tile strokes and event edits across two clients', () => {
    const base = makeMap();
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    seedMapYDoc(docA, base);
    Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));

    // Client A paints tile index 0 and edits EV001
    const nextA: MVMapData = structuredClone(base);
    nextA.data[0] = 2816;
    (nextA.events[1] as MVMapEvent).name = 'Alice NPC';
    applyMapDataDiffToYDoc(docA, base, nextA);

    // Client B concurrently paints tile index 5 and edits EV002
    const nextB: MVMapData = structuredClone(base);
    nextB.data[5] = 2048;
    (nextB.events[2] as MVMapEvent).x = 3;
    applyMapDataDiffToYDoc(docB, base, nextB);

    // Cross-sync updates encoded as base64 (exact wire format)
    const updA = base64ToUint8(uint8ToBase64(Y.encodeStateAsUpdate(docA)));
    const updB = base64ToUint8(uint8ToBase64(Y.encodeStateAsUpdate(docB)));
    Y.applyUpdate(docA, updB, 'remote');
    Y.applyUpdate(docB, updA, 'remote');

    const mergedA = readMapDataFromYDoc(docA, base);
    const mergedB = readMapDataFromYDoc(docB, base);
    expect(mergedA).toEqual(mergedB);
    expect(mergedA.data[0]).toBe(2816);
    expect(mergedA.data[5]).toBe(2048);
    expect(mergedA.events[1]?.name).toBe('Alice NPC');
    expect(mergedA.events[2]?.x).toBe(3);
  });

  test('merges concurrent database array edits', () => {
    const base = [null, { id: 1, name: 'Harold' }, { id: 2, name: 'Therese' }];
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    seedDbArrayYDoc(docA, base);
    Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));

    const nextA = [null, { id: 1, name: 'Harold II' }, { id: 2, name: 'Therese' }];
    const nextB = [null, { id: 1, name: 'Harold' }, { id: 2, name: 'Therese IV' }];
    applyDbArrayDiffToYDoc(docA, base, nextA);
    applyDbArrayDiffToYDoc(docB, base, nextB);

    Y.applyUpdate(docA, Y.encodeStateAsUpdate(docB));
    Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));

    expect(readDbArrayFromYDoc(docA, base)).toEqual([
      null,
      { id: 1, name: 'Harold II' },
      { id: 2, name: 'Therese IV' },
    ]);
    expect(readDbArrayFromYDoc(docB, base)).toEqual(readDbArrayFromYDoc(docA, base));
  });

  test('merges concurrent System.json object field edits', () => {
    const base = { gameTitle: 'Old', startMapId: 1, currencyUnit: 'G' };
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    seedDbObjectYDoc(docA, base);
    Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));

    applyDbObjectDiffToYDoc(docA, base, { ...base, gameTitle: 'New Quest' });
    applyDbObjectDiffToYDoc(docB, base, { ...base, startMapId: 3 });

    Y.applyUpdate(docA, Y.encodeStateAsUpdate(docB));
    expect(readDbObjectFromYDoc(docA, base)).toEqual({
      gameTitle: 'New Quest',
      startMapId: 3,
      currencyUnit: 'G',
    });
  });
});
