import { describe, expect, test } from 'bun:test';
import {
  computeAutotileShape,
  getAutotileShape,
  makeAutotileId,
  readTile,
  TILE_ID_A1,
  TILE_ID_A2,
  TILE_ID_A3,
} from './mvTilemap';
import { applyFloodFill, applyShape, getEllipseCells, getRectCells, resizeMapData } from './mapTools';

describe('MV Tilemap autotile solver & tools', () => {
  const GRASS = TILE_ID_A2; // kind 16
  const WALL = TILE_ID_A3;  // kind 48 (roof)
  const WATERFALL = TILE_ID_A1 + 5 * 48; // kind 5 (odd waterfall)

  test('computes floor autotile shapes matching RPG Maker MV', () => {
    const w = 5;
    const h = 5;
    const d = new Array<number>(w * h * 6).fill(0);
    const put = (x: number, y: number) => {
      d[y * w + x] = GRASS;
    };

    // Isolated 1x1 island -> shape 46
    put(2, 2);
    expect(computeAutotileShape(d, w, h, 2, 2, 0)).toBe(46);

    // Full interior 3x3 block center -> shape 0
    for (let y = 1; y <= 3; y++) for (let x = 1; x <= 3; x++) put(x, y);
    expect(computeAutotileShape(d, w, h, 2, 2, 0)).toBe(0);
    expect(computeAutotileShape(d, w, h, 1, 1, 0)).toBe(34); // top-left corner
    expect(computeAutotileShape(d, w, h, 3, 1, 0)).toBe(36); // top-right corner
    expect(computeAutotileShape(d, w, h, 3, 3, 0)).toBe(38); // bottom-right corner
    expect(computeAutotileShape(d, w, h, 1, 3, 0)).toBe(40); // bottom-left corner

    // Inner diagonal cutout (missing top-left diagonal) -> bit 1
    d[1 * w + 1] = 0;
    expect(computeAutotileShape(d, w, h, 2, 2, 0)).toBe(1);
  });

  test('treats map edges as connected (flush borders)', () => {
    const w = 3;
    const h = 3;
    const d = new Array<number>(w * h * 6).fill(0);
    d[0] = GRASS; // top-left corner (0,0) -> up & left are OOB (connected!)
    d[1] = GRASS;
    d[w] = GRASS;
    d[w + 1] = GRASS;
    expect(computeAutotileShape(d, w, h, 0, 0, 0)).toBe(0);
  });

  test('computes wall and waterfall autotile shapes', () => {
    const w = 3;
    const h = 3;
    const d = new Array<number>(w * h * 6).fill(0);
    d[1 * w + 1] = WALL;
    expect(computeAutotileShape(d, w, h, 1, 1, 0)).toBe(15); // all sides exposed

    d[1 * w + 1] = WATERFALL;
    expect(computeAutotileShape(d, w, h, 1, 1, 0)).toBe(3); // left & right exposed
    d[1 * w + 0] = WATERFALL;
    expect(computeAutotileShape(d, w, h, 1, 1, 0)).toBe(2); // only right exposed
  });

  test('flood fill, rectangle, ellipse, and resize preserve layers', () => {
    const w = 6;
    const h = 6;
    let d = new Array<number>(w * h * 6).fill(0);
    d = applyFloodFill(d, w, h, 0, 0, GRASS, 0, 'map', 0);
    expect(getAutotileShape(readTile(d, w, h, 2, 2, 0))).toBe(0);

    d = applyShape(d, w, h, getRectCells(1, 1, 2, 2), 1, 1, 2, 2, [[makeAutotileId(48, 0)]], 0, 'map', 0, false);
    expect(readTile(d, w, h, 1, 1, 0)).toBeGreaterThanOrEqual(TILE_ID_A3);

    d = applyShape(d, w, h, getEllipseCells(3, 3, 5, 5), 3, 3, 5, 5, [[0]], 'auto', 'region', 7, false);
    expect(readTile(d, w, h, 4, 4, 5)).toBe(7);

    const resized = resizeMapData(d, w, h, 10, 8);
    expect(resized.length).toBe(10 * 8 * 6);
    expect(readTile(resized, 10, 8, 4, 4, 5)).toBe(7);
    expect(readTile(resized, 10, 8, 8, 7, 0)).toBe(0);
  });
});
