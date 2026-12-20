import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flattenBlocks, unflattenCommands } from './converter';
import { COMMAND_CATALOG, getCommandDef } from './catalog';
import { createDefaultBlock } from './defaults';
import { formatBlockSummary } from './summary';
import type { EventReferenceData, MVEventCommand, MVMapData } from './types';

const map001Path = resolve(import.meta.dir, '../../../../../projects/Project1/data/Map001.json');
const map002Path = resolve(import.meta.dir, '../../../../../projects/Project1/data/Map002.json');

describe('MV Event Command Converter (lossless round-trip)', () => {
  test.skipIf(!existsSync(map001Path))('round-trips all real events in Project1 Map001.json', () => {
    const raw = readFileSync(map001Path, 'utf8');
    const map = JSON.parse(raw) as MVMapData;

    for (const ev of map.events) {
      if (!ev) continue;
      for (const page of ev.pages) {
        const blocks = unflattenCommands(page.list);
        const flat = flattenBlocks(blocks);
        expect(flat).toEqual(page.list);
      }
    }
  });

  test.skipIf(!existsSync(map002Path))('round-trips all real events in Project1 Map002.json (including 108/408 chunks)', () => {
    const raw = readFileSync(map002Path, 'utf8');
    const map = JSON.parse(raw) as MVMapData;

    for (const ev of map.events) {
      if (!ev) continue;
      for (const page of ev.pages) {
        const blocks = unflattenCommands(page.list);
        const flat = flattenBlocks(blocks);
        expect(flat).toEqual(page.list);
      }
    }
  });

  test('round-trips deeply nested 111/411/412, 102/402/403/404, 112/413, and 355/655', () => {
    const list: MVEventCommand[] = [
      { code: 112, indent: 0, parameters: [] },
      { code: 111, indent: 1, parameters: [0, 1, 0] },
      { code: 102, indent: 2, parameters: [['Yes', 'No'], 1, -2, 2, 0] },
      { code: 402, indent: 2, parameters: [0, 'Yes'] },
      { code: 355, indent: 3, parameters: ['console.log("a");'] },
      { code: 655, indent: 3, parameters: ['console.log("b");'] },
      { code: 0, indent: 3, parameters: [] },
      { code: 402, indent: 2, parameters: [1, 'No'] },
      { code: 113, indent: 3, parameters: [] },
      { code: 0, indent: 3, parameters: [] },
      { code: 403, indent: 2, parameters: [6, null] },
      { code: 115, indent: 3, parameters: [] },
      { code: 0, indent: 3, parameters: [] },
      { code: 404, indent: 2, parameters: [] },
      { code: 0, indent: 2, parameters: [] },
      { code: 411, indent: 1, parameters: [] },
      { code: 230, indent: 2, parameters: [60] },
      { code: 0, indent: 2, parameters: [] },
      { code: 412, indent: 1, parameters: [] },
      { code: 0, indent: 1, parameters: [] },
      { code: 413, indent: 0, parameters: [] },
      { code: 0, indent: 0, parameters: [] },
    ];

    const blocks = unflattenCommands(list);
    expect(blocks.length).toBe(1);
    expect(blocks[0].code).toBe(112);
    expect(blocks[0].bodyBlocks?.[0].code).toBe(111);
    expect(blocks[0].bodyBlocks?.[0].hasElse).toBe(true);
    expect(blocks[0].bodyBlocks?.[0].thenBlocks?.[0].code).toBe(102);
    expect(blocks[0].bodyBlocks?.[0].thenBlocks?.[0].hasCancelBranch).toBe(true);

    const flat = flattenBlocks(blocks);
    expect(flat).toEqual(list);
  });

  test('preserves unimplemented commands losslessly', () => {
    const list: MVEventCommand[] = [
      { code: 212, indent: 0, parameters: [-1, 41, true] },
      { code: 213, indent: 0, parameters: [0, 1, false] },
      { code: 999, indent: 0, parameters: ['custom', { foo: 'bar' }] },
      { code: 0, indent: 0, parameters: [] },
    ];

    const blocks = unflattenCommands(list);
    const flat = flattenBlocks(blocks);
    expect(flat).toEqual(list);
  });

  test('supports all 22 newly implemented MV event commands cleanly', () => {
    const codes = [
      211, 212, 213, 214,
      224, 225, 236,
      232, 233, 234,
      243, 244, 246, 251,
      311, 312, 313, 314,
      351, 352, 353, 354,
    ];
    const refs = {
      projectId: 'Project1',
      system: null,
      mapInfos: [],
      actors: [null, { id: 1, name: 'Harold' }],
      items: [],
      weapons: [],
      armors: [],
      skills: [],
      states: [null, { id: 1, name: 'Knockout' }],
      commonEvents: [],
      mapEvents: [],
    } as unknown as EventReferenceData;

    const blocks = codes.map((c) => {
      expect(getCommandDef(c).implemented).toBe(true);
      const blk = createDefaultBlock(c);
      expect(typeof formatBlockSummary(blk, refs, 'de')).toBe('string');
      return blk;
    });

    const flat = flattenBlocks(blocks);
    const roundTripped = unflattenCommands(flat);
    expect(roundTripped.map((b) => b.code)).toEqual(codes);
  });

  test('v1.0.0: 100% of COMMAND_CATALOG is implemented with valid defaults and summaries', () => {
    const refs = {
      projectId: 'Project1',
      system: null,
      mapInfos: [],
      actors: [null, { id: 1, name: 'Harold' }],
      items: [null, { id: 1, name: 'Potion' }],
      weapons: [null, { id: 1, name: 'Sword' }],
      armors: [null, { id: 1, name: 'Shield' }],
      skills: [null, { id: 1, name: 'Attack' }],
      states: [null, { id: 1, name: 'Knockout' }],
      commonEvents: [],
      classes: [null, { id: 1, name: 'Hero' }],
      enemies: [null, { id: 1, name: 'Slime' }],
      troops: [null, { id: 1, name: 'Slime*2' }],
      animations: [null, { id: 1, name: 'Hit' }],
      tilesets: [null, { id: 1, name: 'Overworld' }],
      mapEvents: [],
    } as unknown as EventReferenceData;

    const unimplemented = COMMAND_CATALOG.filter((c) => !c.implemented);
    expect(unimplemented).toEqual([]);
    expect(COMMAND_CATALOG.length).toBeGreaterThanOrEqual(100);

    for (const def of COMMAND_CATALOG) {
      const blk = createDefaultBlock(def.code);
      expect(typeof formatBlockSummary(blk, refs, 'de')).toBe('string');
      expect(typeof formatBlockSummary(blk, refs, 'en')).toBe('string');
    }
  });

  test('v1.0.0: round-trips 105/405 scrolling text, 301/601-604 battle branches, and 302/605 shop goods', () => {
    const list: MVEventCommand[] = [
      { code: 105, indent: 0, parameters: [3, true] },
      { code: 405, indent: 0, parameters: ['Line 1'] },
      { code: 405, indent: 0, parameters: ['Line 2'] },
      { code: 301, indent: 0, parameters: [0, 1, true, true] },
      { code: 601, indent: 0, parameters: [] },
      { code: 125, indent: 1, parameters: [0, 0, 100] },
      { code: 0, indent: 1, parameters: [] },
      { code: 602, indent: 0, parameters: [] },
      { code: 0, indent: 1, parameters: [] },
      { code: 603, indent: 0, parameters: [] },
      { code: 353, indent: 1, parameters: [] },
      { code: 0, indent: 1, parameters: [] },
      { code: 604, indent: 0, parameters: [] },
      { code: 302, indent: 0, parameters: [0, 1, 0, 0, true] },
      { code: 605, indent: 0, parameters: [1, 2, 1, 500] },
      { code: 605, indent: 0, parameters: [2, 3, 0, 0] },
      { code: 0, indent: 0, parameters: [] },
    ];

    const blocks = unflattenCommands(list);
    expect(blocks.length).toBe(3);
    expect(blocks[0].lines).toEqual(['Line 1', 'Line 2']);
    expect(blocks[1].hasBattleBranches).toBe(true);
    expect(blocks[1].winBlocks?.[0].code).toBe(125);
    expect(blocks[1].loseBlocks?.[0].code).toBe(353);
    expect(blocks[2].shopGoods?.length).toBe(3);
    expect(blocks[2].shopGoods?.[1]).toEqual({ type: 1, id: 2, priceType: 1, price: 500 });

    const flat = flattenBlocks(blocks);
    expect(flat).toEqual(list);
  });
});
