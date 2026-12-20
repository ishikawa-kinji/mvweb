// Exact port of RPG Maker MV 1.6.3 Tilemap constants, classifiers, lookup tables
// and autotile shape solver (verified against projects/Project1/js/rpg_core.js).

export const TILE_SIZE = 48;
export const TILE_ID_B = 0;
export const TILE_ID_C = 256;
export const TILE_ID_D = 512;
export const TILE_ID_E = 768;
export const TILE_ID_A5 = 1536;
export const TILE_ID_A1 = 2048;
export const TILE_ID_A2 = 2816;
export const TILE_ID_A3 = 4352;
export const TILE_ID_A4 = 5888;
export const TILE_ID_MAX = 8192;

export function isVisibleTile(tileId: number): boolean {
  return tileId > 0 && tileId < TILE_ID_MAX;
}

export function isAutotile(tileId: number): boolean {
  return tileId >= TILE_ID_A1;
}

export function getAutotileKind(tileId: number): number {
  return Math.floor((tileId - TILE_ID_A1) / 48);
}

export function getAutotileShape(tileId: number): number {
  return (tileId - TILE_ID_A1) % 48;
}

export function makeAutotileId(kind: number, shape: number): number {
  return TILE_ID_A1 + kind * 48 + shape;
}

export function isSameKindTile(tileId1: number, tileId2: number): boolean {
  if (isAutotile(tileId1) && isAutotile(tileId2)) {
    return getAutotileKind(tileId1) === getAutotileKind(tileId2);
  }
  return tileId1 === tileId2;
}

export function isTileA1(tileId: number): boolean {
  return tileId >= TILE_ID_A1 && tileId < TILE_ID_A2;
}

export function isTileA2(tileId: number): boolean {
  return tileId >= TILE_ID_A2 && tileId < TILE_ID_A3;
}

export function isTileA3(tileId: number): boolean {
  return tileId >= TILE_ID_A3 && tileId < TILE_ID_A4;
}

export function isTileA4(tileId: number): boolean {
  return tileId >= TILE_ID_A4 && tileId < TILE_ID_MAX;
}

export function isTileA5(tileId: number): boolean {
  return tileId >= TILE_ID_A5 && tileId < TILE_ID_A1;
}

export function isWaterTile(tileId: number): boolean {
  if (isTileA1(tileId)) {
    return !(tileId >= TILE_ID_A1 + 96 && tileId < TILE_ID_A1 + 192);
  }
  return false;
}

export function isWaterfallTile(tileId: number): boolean {
  if (tileId >= TILE_ID_A1 + 192 && tileId < TILE_ID_A2) {
    return getAutotileKind(tileId) % 2 === 1;
  }
  return false;
}

export function isGroundTile(tileId: number): boolean {
  return isTileA1(tileId) || isTileA2(tileId) || isTileA5(tileId);
}

export function isShadowingTile(tileId: number): boolean {
  return isTileA3(tileId) || isTileA4(tileId);
}

export function isRoofTile(tileId: number): boolean {
  return isTileA3(tileId) && getAutotileKind(tileId) % 16 < 8;
}

export function isWallTopTile(tileId: number): boolean {
  return isTileA4(tileId) && getAutotileKind(tileId) % 16 < 8;
}

export function isWallSideTile(tileId: number): boolean {
  return (isTileA3(tileId) || isTileA4(tileId)) && getAutotileKind(tileId) % 16 >= 8;
}

export function isWallTile(tileId: number): boolean {
  return isWallTopTile(tileId) || isWallSideTile(tileId);
}

export function isFloorTypeAutotile(tileId: number): boolean {
  return (isTileA1(tileId) && !isWaterfallTile(tileId)) || isTileA2(tileId) || isWallTopTile(tileId);
}

export function isWallTypeAutotile(tileId: number): boolean {
  return isRoofTile(tileId) || isWallSideTile(tileId);
}

export function isWaterfallTypeAutotile(tileId: number): boolean {
  return isWaterfallTile(tileId);
}

export function isHigherTile(flags: number[], tileId: number): boolean {
  return ((flags[tileId] ?? 0) & 0x10) !== 0;
}

export function isTableTile(flags: number[], tileId: number): boolean {
  return isTileA2(tileId) && ((flags[tileId] ?? 0) & 0x80) !== 0;
}

// Verbatim lookup tables from RPG Maker MV rpg_core.js lines 5388-5440
export const FLOOR_AUTOTILE_TABLE: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[2,4],[1,4],[2,3],[1,3]],[[2,0],[1,4],[2,3],[1,3]],
  [[2,4],[3,0],[2,3],[1,3]],[[2,0],[3,0],[2,3],[1,3]],
  [[2,4],[1,4],[2,3],[3,1]],[[2,0],[1,4],[2,3],[3,1]],
  [[2,4],[3,0],[2,3],[3,1]],[[2,0],[3,0],[2,3],[3,1]],
  [[2,4],[1,4],[2,1],[1,3]],[[2,0],[1,4],[2,1],[1,3]],
  [[2,4],[3,0],[2,1],[1,3]],[[2,0],[3,0],[2,1],[1,3]],
  [[2,4],[1,4],[2,1],[3,1]],[[2,0],[1,4],[2,1],[3,1]],
  [[2,4],[3,0],[2,1],[3,1]],[[2,0],[3,0],[2,1],[3,1]],
  [[0,4],[1,4],[0,3],[1,3]],[[0,4],[3,0],[0,3],[1,3]],
  [[0,4],[1,4],[0,3],[3,1]],[[0,4],[3,0],[0,3],[3,1]],
  [[2,2],[1,2],[2,3],[1,3]],[[2,2],[1,2],[2,3],[3,1]],
  [[2,2],[1,2],[2,1],[1,3]],[[2,2],[1,2],[2,1],[3,1]],
  [[2,4],[3,4],[2,3],[3,3]],[[2,4],[3,4],[2,1],[3,3]],
  [[2,0],[3,4],[2,3],[3,3]],[[2,0],[3,4],[2,1],[3,3]],
  [[2,4],[1,4],[2,5],[1,5]],[[2,0],[1,4],[2,5],[1,5]],
  [[2,4],[3,0],[2,5],[1,5]],[[2,0],[3,0],[2,5],[1,5]],
  [[0,4],[3,4],[0,3],[3,3]],[[2,2],[1,2],[2,5],[1,5]],
  [[0,2],[1,2],[0,3],[1,3]],[[0,2],[1,2],[0,3],[3,1]],
  [[2,2],[3,2],[2,3],[3,3]],[[2,2],[3,2],[2,1],[3,3]],
  [[2,4],[3,4],[2,5],[3,5]],[[2,0],[3,4],[2,5],[3,5]],
  [[0,4],[1,4],[0,5],[1,5]],[[0,4],[3,0],[0,5],[1,5]],
  [[0,2],[3,2],[0,3],[3,3]],[[0,2],[1,2],[0,5],[1,5]],
  [[0,4],[3,4],[0,5],[3,5]],[[2,2],[3,2],[2,5],[3,5]],
  [[0,2],[3,2],[0,5],[3,5]],[[0,0],[1,0],[0,1],[1,1]],
];

export const WALL_AUTOTILE_TABLE: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[2,2],[1,2],[2,1],[1,1]],[[0,2],[1,2],[0,1],[1,1]],
  [[2,0],[1,0],[2,1],[1,1]],[[0,0],[1,0],[0,1],[1,1]],
  [[2,2],[3,2],[2,1],[3,1]],[[0,2],[3,2],[0,1],[3,1]],
  [[2,0],[3,0],[2,1],[3,1]],[[0,0],[3,0],[0,1],[3,1]],
  [[2,2],[1,2],[2,3],[1,3]],[[0,2],[1,2],[0,3],[1,3]],
  [[2,0],[1,0],[2,3],[1,3]],[[0,0],[1,0],[0,3],[1,3]],
  [[2,2],[3,2],[2,3],[3,3]],[[0,2],[3,2],[0,3],[3,3]],
  [[2,0],[3,0],[2,3],[3,3]],[[0,0],[3,0],[0,3],[3,3]],
];

export const WATERFALL_AUTOTILE_TABLE: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[2,0],[1,0],[2,1],[1,1]],[[0,0],[1,0],[0,1],[1,1]],
  [[2,0],[3,0],[2,1],[3,1]],[[0,0],[3,0],[0,1],[3,1]],
];

export function readTile(data: number[], width: number, height: number, x: number, y: number, z: number): number {
  if (x < 0 || x >= width || y < 0 || y >= height || z < 0 || z >= 6) return 0;
  return data[(z * height + y) * width + x] ?? 0;
}

export function setTileMut(data: number[], width: number, height: number, x: number, y: number, z: number, val: number): void {
  if (x < 0 || x >= width || y < 0 || y >= height || z < 0 || z >= 6) return;
  data[(z * height + y) * width + x] = val;
}

/**
 * Computes the exact RPG Maker MV autotile shape for cell (x, y, z).
 * Out-of-bounds neighbors count as connected so map borders stay flush.
 */
export function computeAutotileShape(
  data: number[],
  width: number,
  height: number,
  x: number,
  y: number,
  z: number,
): number {
  const tileId = readTile(data, width, height, x, y, z);
  if (!isAutotile(tileId)) return 0;

  const same = (nx: number, ny: number): boolean => {
    if (nx < 0 || nx >= width || ny < 0 || ny >= height) return true;
    const other = readTile(data, width, height, nx, ny, z);
    return isSameKindTile(tileId, other);
  };

  if (isWaterfallTile(tileId)) {
    const l = same(x - 1, y);
    const r = same(x + 1, y);
    return (!l ? 1 : 0) | (!r ? 2 : 0);
  }

  if (isWallTypeAutotile(tileId)) {
    const l = same(x - 1, y);
    const u = same(x, y - 1);
    const r = same(x + 1, y);
    const d = same(x, y + 1);
    return (!l ? 1 : 0) | (!u ? 2 : 0) | (!r ? 4 : 0) | (!d ? 8 : 0);
  }

  // Floor-type autotile (A1 water/ground, A2 ground, A4 wall top): 0..47
  const u = same(x, y - 1);
  const d = same(x, y + 1);
  const l = same(x - 1, y);
  const r = same(x + 1, y);
  const ul = same(x - 1, y - 1);
  const ur = same(x + 1, y - 1);
  const dl = same(x - 1, y + 1);
  const dr = same(x + 1, y + 1);

  if (!u && !d && !l && !r) return 46;
  if (d && !u && !l && !r) return 42;
  if (r && !u && !d && !l) return 43;
  if (u && !d && !l && !r) return 44;
  if (l && !u && !d && !r) return 45;
  if (u && d && !l && !r) return 32;
  if (l && r && !u && !d) return 33;
  if (!u && !l && d && r) return 34 + (!dr ? 1 : 0);
  if (!u && !r && d && l) return 36 + (!dl ? 1 : 0);
  if (!d && !r && u && l) return 38 + (!ul ? 1 : 0);
  if (!d && !l && u && r) return 40 + (!ur ? 1 : 0);
  if (!l && u && d && r) return 16 + (!ur ? 1 : 0) + (!dr ? 2 : 0);
  if (!u && l && r && d) return 20 + (!dr ? 1 : 0) + (!dl ? 2 : 0);
  if (!r && u && d && l) return 24 + (!dl ? 1 : 0) + (!ul ? 2 : 0);
  if (!d && l && r && u) return 28 + (!ul ? 1 : 0) + (!ur ? 2 : 0);
  return (!ul ? 1 : 0) + (!ur ? 2 : 0) + (!dr ? 4 : 0) + (!dl ? 8 : 0);
}

/**
 * Recalculates autotile shapes for all provided coordinates and their 8 surrounding neighbors.
 */
export function recalcAutotilesAround(
  data: number[],
  width: number,
  height: number,
  coords: ReadonlyArray<{ x: number; y: number }>,
  layers: number[] = [0, 1],
): void {
  const visited = new Set<number>();
  for (const c of coords) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = c.x + dx;
        const ny = c.y + dy;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const key = ny * width + nx;
        if (visited.has(key)) continue;
        visited.add(key);
        for (const z of layers) {
          const tileId = readTile(data, width, height, nx, ny, z);
          if (isAutotile(tileId)) {
            const kind = getAutotileKind(tileId);
            const shape = computeAutotileShape(data, width, height, nx, ny, z);
            setTileMut(data, width, height, nx, ny, z, makeAutotileId(kind, shape));
          }
        }
      }
    }
  }
}

export function normalizeBaseTileId(tileId: number): number {
  if (!isAutotile(tileId)) return tileId;
  return makeAutotileId(getAutotileKind(tileId), 0);
}

export function palettePreviewShape(tileId: number): number {
  if (!isAutotile(tileId)) return 0;
  if (isWaterfallTypeAutotile(tileId)) return 0;
  if (isWallTypeAutotile(tileId)) return 15;
  return 47;
}

export function getDefaultLayerForTile(tileId: number): 0 | 1 | 'upper' {
  if (isTileA1(tileId)) {
    const kind = getAutotileKind(tileId);
    if (kind === 2 || kind === 3) return 1;
    return 0;
  }
  if (isTileA2(tileId)) {
    const kind = getAutotileKind(tileId);
    if (kind % 8 >= 4) return 1;
    return 0;
  }
  if (isTileA3(tileId) || isTileA4(tileId) || isTileA5(tileId)) {
    return 0;
  }
  return 'upper';
}
