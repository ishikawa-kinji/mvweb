import {
  getDefaultLayerForTile,
  isAutotile,
  isSameKindTile,
  isShadowingTile,
  normalizeBaseTileId,
  readTile,
  recalcAutotilesAround,
  setTileMut,
} from './mvTilemap';

export type ExplicitLayer = 'auto' | 0 | 1 | 2 | 3;

export function resolveTargetLayer(
  data: number[],
  w: number,
  h: number,
  x: number,
  y: number,
  tileId: number,
  explicit: ExplicitLayer,
): number {
  if (explicit !== 'auto') return explicit;
  const def = getDefaultLayerForTile(tileId);
  if (def !== 'upper') return def;

  const cur2 = readTile(data, w, h, x, y, 2);
  const cur3 = readTile(data, w, h, x, y, 3);
  if (cur2 === 0) return 2;
  if (cur2 === tileId) return 2;
  if (cur3 === 0) return 3;
  return 3;
}

function updateAutoShadowAt(data: number[], w: number, h: number, x: number, y: number): void {
  if (x < 0 || x >= w || y < 0 || y >= h) return;
  const left = readTile(data, w, h, x - 1, y, 0);
  const leftUp = readTile(data, w, h, x - 1, y - 1, 0);
  const cur = readTile(data, w, h, x, y, 0);
  const shouldShadow = isShadowingTile(left) && isShadowingTile(leftUp) && !isShadowingTile(cur);
  // Bit 0 (1) = upper-left, Bit 2 (4) = lower-left (matches RPG Maker MV wall drop shadow)
  const existing = readTile(data, w, h, x, y, 4);
  if (shouldShadow) {
    setTileMut(data, w, h, x, y, 4, existing | 0x05);
  }
}

export function applyBrushStamp(
  data: number[],
  w: number,
  h: number,
  originX: number,
  originY: number,
  brush: number[][],
  explicitLayer: ExplicitLayer,
): number[] {
  const next = [...data];
  const touched: { x: number; y: number }[] = [];

  for (let by = 0; by < brush.length; by++) {
    for (let bx = 0; bx < brush[by].length; bx++) {
      const tx = originX + bx;
      const ty = originY + by;
      if (tx < 0 || tx >= w || ty < 0 || ty >= h) continue;
      const rawTile = brush[by][bx];
      const baseTile = normalizeBaseTileId(rawTile);
      const z = resolveTargetLayer(next, w, h, tx, ty, baseTile, explicitLayer);
      setTileMut(next, w, h, tx, ty, z, baseTile);
      touched.push({ x: tx, y: ty });
      if (z === 0 && isShadowingTile(baseTile)) {
        updateAutoShadowAt(next, w, h, tx + 1, ty);
        updateAutoShadowAt(next, w, h, tx + 1, ty + 1);
      }
    }
  }

  recalcAutotilesAround(next, w, h, touched, [0, 1]);
  return next;
}

export function applyRegionStamp(
  data: number[],
  w: number,
  h: number,
  x: number,
  y: number,
  regionId: number,
): number[] {
  if (x < 0 || x >= w || y < 0 || y >= h) return data;
  const clamped = Math.max(0, Math.min(255, Math.round(regionId)));
  if (readTile(data, w, h, x, y, 5) === clamped) return data;
  const next = [...data];
  setTileMut(next, w, h, x, y, 5, clamped);
  return next;
}

export function eraseTileAt(
  data: number[],
  w: number,
  h: number,
  x: number,
  y: number,
  mode: 'map' | 'region' | 'shadow',
  explicitLayer: ExplicitLayer = 'auto',
): number[] {
  if (x < 0 || x >= w || y < 0 || y >= h) return data;
  const next = [...data];

  if (mode === 'region') {
    setTileMut(next, w, h, x, y, 5, 0);
    return next;
  }
  if (mode === 'shadow') {
    setTileMut(next, w, h, x, y, 4, 0);
    return next;
  }

  if (explicitLayer !== 'auto') {
    setTileMut(next, w, h, x, y, explicitLayer, 0);
  } else {
    for (let z = 3; z >= 0; z--) {
      if (readTile(next, w, h, x, y, z) !== 0) {
        setTileMut(next, w, h, x, y, z, 0);
        break;
      }
    }
  }
  recalcAutotilesAround(next, w, h, [{ x, y }], [0, 1]);
  return next;
}

export function toggleShadowQuadrant(
  data: number[],
  w: number,
  h: number,
  x: number,
  y: number,
  bit: number,
  erase: boolean,
): number[] {
  if (x < 0 || x >= w || y < 0 || y >= h) return data;
  const cur = readTile(data, w, h, x, y, 4);
  const nextVal = erase ? (cur & ~bit) : (cur | bit);
  if (nextVal === cur) return data;
  const next = [...data];
  setTileMut(next, w, h, x, y, 4, nextVal);
  return next;
}

export function getRectCells(x0: number, y0: number, x1: number, y1: number): { x: number; y: number }[] {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const cells: { x: number; y: number }[] = [];
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      cells.push({ x, y });
    }
  }
  return cells;
}

export function getEllipseCells(x0: number, y0: number, x1: number, y1: number): { x: number; y: number }[] {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const rx = (maxX - minX + 1) / 2;
  const ry = (maxY - minY + 1) / 2;
  const cx = minX + rx;
  const cy = minY + ry;
  const cells: { x: number; y: number }[] = [];
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1.0 + 1e-6) {
        cells.push({ x, y });
      }
    }
  }
  return cells;
}

export function applyShape(
  data: number[],
  w: number,
  h: number,
  cells: { x: number; y: number }[],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  brush: number[][],
  explicitLayer: ExplicitLayer,
  mode: 'map' | 'region',
  regionId: number,
  isEraser: boolean,
): number[] {
  const next = [...data];
  const minX = Math.min(x0, x1);
  const minY = Math.min(y0, y1);
  const bh = Math.max(1, brush.length);
  const bw = Math.max(1, brush[0]?.length ?? 1);
  const touched: { x: number; y: number }[] = [];

  for (const { x, y } of cells) {
    if (x < 0 || x >= w || y < 0 || y >= h) continue;
    if (mode === 'region') {
      setTileMut(next, w, h, x, y, 5, isEraser ? 0 : regionId);
      continue;
    }
    if (isEraser) {
      if (explicitLayer !== 'auto') setTileMut(next, w, h, x, y, explicitLayer, 0);
      else {
        for (let z = 3; z >= 0; z--) {
          if (readTile(next, w, h, x, y, z) !== 0) {
            setTileMut(next, w, h, x, y, z, 0);
            break;
          }
        }
      }
      touched.push({ x, y });
      continue;
    }
    const rawTile = brush[(y - minY) % bh][(x - minX) % bw];
    const baseTile = normalizeBaseTileId(rawTile);
    const z = resolveTargetLayer(next, w, h, x, y, baseTile, explicitLayer);
    setTileMut(next, w, h, x, y, z, baseTile);
    touched.push({ x, y });
  }

  if (mode === 'map') {
    recalcAutotilesAround(next, w, h, touched, [0, 1]);
  }
  return next;
}

export function applyFloodFill(
  data: number[],
  w: number,
  h: number,
  startX: number,
  startY: number,
  tileId: number,
  explicitLayer: ExplicitLayer,
  mode: 'map' | 'region',
  regionId: number,
): number[] {
  if (startX < 0 || startX >= w || startY < 0 || startY >= h) return data;

  const next = [...data];
  const z = mode === 'region' ? 5 : resolveTargetLayer(next, w, h, startX, startY, tileId, explicitLayer);
  const replacement = mode === 'region' ? Math.max(0, Math.min(255, regionId)) : normalizeBaseTileId(tileId);
  const targetVal = readTile(next, w, h, startX, startY, z);

  if (mode === 'region' ? targetVal === replacement : isSameKindTile(targetVal, replacement)) {
    return data;
  }

  const visited = new Uint8Array(w * h);
  const queue: number[] = [startY * w + startX];
  visited[startY * w + startX] = 1;
  const touched: { x: number; y: number }[] = [];

  while (queue.length > 0) {
    const idx = queue.pop()!;
    const x = idx % w;
    const y = Math.floor(idx / w);
    setTileMut(next, w, h, x, y, z, replacement);
    touched.push({ x, y });

    const neighbors = [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ];
    for (const [nx, ny] of neighbors) {
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
      const nIdx = ny * w + nx;
      if (visited[nIdx]) continue;
      const nv = readTile(next, w, h, nx, ny, z);
      const match = mode === 'region' ? nv === targetVal : isSameKindTile(nv, targetVal);
      if (match) {
        visited[nIdx] = 1;
        queue.push(nIdx);
      }
    }
  }

  if (mode === 'map') {
    recalcAutotilesAround(next, w, h, touched, [0, 1]);
  }
  return next;
}

export function eyedropTile(
  data: number[],
  w: number,
  h: number,
  x: number,
  y: number,
  mode: 'map' | 'region',
): number {
  if (mode === 'region') {
    return readTile(data, w, h, x, y, 5);
  }
  for (let z = 3; z >= 0; z--) {
    const v = readTile(data, w, h, x, y, z);
    if (v > 0) {
      return isAutotile(v) ? normalizeBaseTileId(v) : v;
    }
  }
  return 0;
}

export function resizeMapData(oldData: number[], oldW: number, oldH: number, newW: number, newH: number): number[] {
  const next = new Array<number>(newW * newH * 6).fill(0);
  const copyW = Math.min(oldW, newW);
  const copyH = Math.min(oldH, newH);
  for (let z = 0; z < 6; z++) {
    for (let y = 0; y < copyH; y++) {
      for (let x = 0; x < copyW; x++) {
        next[(z * newH + y) * newW + x] = oldData[(z * oldH + y) * oldW + x] ?? 0;
      }
    }
  }
  return next;
}
