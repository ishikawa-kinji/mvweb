import {
  FLOOR_AUTOTILE_TABLE,
  getAutotileKind,
  getAutotileShape,
  isAutotile,
  isHigherTile,
  isShadowingTile,
  isTableTile,
  isTileA1,
  isTileA2,
  isTileA3,
  isTileA4,
  isTileA5,
  isVisibleTile,
  readTile,
  TILE_SIZE,
  WALL_AUTOTILE_TABLE,
  WATERFALL_AUTOTILE_TABLE,
} from './mvTilemap';
import type { MVSystem } from '../database/types';
import type { MVMapData, MVMapEvent } from '../events/types';
import { isSingleCharacterSheet } from '../../components/pickers/CharacterPicker';

export type TilesetBitmaps = (HTMLImageElement | null)[];

/**
 * Draws a single RPG Maker MV tile (normal or autotile) onto a 2D canvas context
 * using the exact algorithms from rpg_core.js.
 */
export function drawTile(
  ctx: CanvasRenderingContext2D,
  bitmaps: TilesetBitmaps,
  flags: number[],
  tileId: number,
  dx: number,
  dy: number,
  size = TILE_SIZE,
  animationFrame = 0,
): void {
  if (!isVisibleTile(tileId)) return;
  if (isAutotile(tileId)) {
    drawAutotile(ctx, bitmaps, flags, tileId, dx, dy, size, animationFrame);
  } else {
    drawNormalTile(ctx, bitmaps, tileId, dx, dy, size);
  }
}

function drawNormalTile(
  ctx: CanvasRenderingContext2D,
  bitmaps: TilesetBitmaps,
  tileId: number,
  dx: number,
  dy: number,
  size: number,
): void {
  const setNumber = isTileA5(tileId) ? 4 : 5 + Math.floor(tileId / 256);
  const source = bitmaps[setNumber];
  if (!source || !source.complete || source.naturalWidth === 0) return;

  const w = TILE_SIZE;
  const h = TILE_SIZE;
  const sx = ((Math.floor(tileId / 128) % 2) * 8 + (tileId % 8)) * w;
  const sy = (Math.floor((tileId % 256) / 8) % 16) * h;

  ctx.drawImage(source, sx, sy, w, h, dx, dy, size, size);
}

function drawAutotile(
  ctx: CanvasRenderingContext2D,
  bitmaps: TilesetBitmaps,
  flags: number[],
  tileId: number,
  dx: number,
  dy: number,
  size: number,
  animationFrame: number,
): void {
  let autotileTable = FLOOR_AUTOTILE_TABLE;
  const kind = getAutotileKind(tileId);
  const shape = getAutotileShape(tileId);
  const tx = kind % 8;
  const ty = Math.floor(kind / 8);
  let bx = 0;
  let by = 0;
  let setNumber = 0;
  let isTable = false;

  if (isTileA1(tileId)) {
    const waterSurfaceIndex = [0, 1, 2, 1][animationFrame % 4];
    setNumber = 0;
    if (kind === 0) {
      bx = waterSurfaceIndex * 2;
      by = 0;
    } else if (kind === 1) {
      bx = waterSurfaceIndex * 2;
      by = 3;
    } else if (kind === 2) {
      bx = 6;
      by = 0;
    } else if (kind === 3) {
      bx = 6;
      by = 3;
    } else {
      bx = Math.floor(tx / 4) * 8;
      by = ty * 6 + (Math.floor(tx / 2) % 2) * 3;
      if (kind % 2 === 0) {
        bx += waterSurfaceIndex * 2;
      } else {
        bx += 6;
        autotileTable = WATERFALL_AUTOTILE_TABLE;
        by += animationFrame % 3;
      }
    }
  } else if (isTileA2(tileId)) {
    setNumber = 1;
    bx = tx * 2;
    by = (ty - 2) * 3;
    isTable = isTableTile(flags, tileId);
  } else if (isTileA3(tileId)) {
    setNumber = 2;
    bx = tx * 2;
    by = (ty - 6) * 2;
    autotileTable = WALL_AUTOTILE_TABLE;
  } else if (isTileA4(tileId)) {
    setNumber = 3;
    bx = tx * 2;
    by = Math.floor((ty - 10) * 2.5 + (ty % 2 === 1 ? 0.5 : 0));
    if (ty % 2 === 1) {
      autotileTable = WALL_AUTOTILE_TABLE;
    }
  }

  const table = autotileTable[shape];
  const source = bitmaps[setNumber];
  if (!table || !source || !source.complete || source.naturalWidth === 0) return;

  const w1 = TILE_SIZE / 2;
  const h1 = TILE_SIZE / 2;
  const dw1 = size / 2;
  const dh1 = size / 2;

  for (let i = 0; i < 4; i++) {
    const qsx = table[i][0];
    const qsy = table[i][1];
    const sx1 = (bx * 2 + qsx) * w1;
    const sy1 = (by * 2 + qsy) * h1;
    const dx1 = dx + (i % 2) * dw1;
    let dy1 = dy + Math.floor(i / 2) * dh1;

    if (isTable && (qsy === 1 || qsy === 5)) {
      const qsx2 = qsy === 1 ? [0, 3, 2, 1][qsx] : qsx;
      const sx2 = (bx * 2 + qsx2) * w1;
      const sy2 = (by * 2 + 3) * h1;
      ctx.drawImage(source, sx2, sy2, w1, h1, dx1, dy1, dw1, dh1);
      dy1 += dh1 / 2;
      ctx.drawImage(source, sx1, sy1, w1, h1 / 2, dx1, dy1, dw1, dh1 / 2);
    } else {
      ctx.drawImage(source, sx1, sy1, w1, h1, dx1, dy1, dw1, dh1);
    }
  }
}

export function drawTableEdge(
  ctx: CanvasRenderingContext2D,
  bitmaps: TilesetBitmaps,
  tileId: number,
  dx: number,
  dy: number,
  size = TILE_SIZE,
): void {
  if (!isTileA2(tileId)) return;
  const source = bitmaps[1];
  if (!source || !source.complete || source.naturalWidth === 0) return;

  const kind = getAutotileKind(tileId);
  const shape = getAutotileShape(tileId);
  const table = FLOOR_AUTOTILE_TABLE[shape];
  if (!table) return;

  const bx = (kind % 8) * 2;
  const by = (Math.floor(kind / 8) - 2) * 3;
  const w1 = TILE_SIZE / 2;
  const h1 = TILE_SIZE / 2;
  const dw1 = size / 2;
  const dh1 = size / 2;

  for (let i = 0; i < 2; i++) {
    const qsx = table[2 + i][0];
    const qsy = table[2 + i][1];
    const sx1 = (bx * 2 + qsx) * w1;
    const sy1 = (by * 2 + qsy) * h1 + h1 / 2;
    const dx1 = dx + (i % 2) * dw1;
    ctx.drawImage(source, sx1, sy1, w1, h1 / 2, dx1, dy, dw1, dh1 / 2);
  }
}

export function drawShadow(
  ctx: CanvasRenderingContext2D,
  shadowBits: number,
  dx: number,
  dy: number,
  size = TILE_SIZE,
): void {
  if ((shadowBits & 0x0f) === 0) return;
  const w1 = size / 2;
  const h1 = size / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  for (let i = 0; i < 4; i++) {
    if (shadowBits & (1 << i)) {
      const dx1 = dx + (i % 2) * w1;
      const dy1 = dy + Math.floor(i / 2) * h1;
      ctx.fillRect(dx1, dy1, w1, h1);
    }
  }
}

export function regionColor(regionId: number): string {
  const hue = (regionId * 47) % 360;
  return `hsla(${hue}, 78%, 55%, 0.45)`;
}

export interface RemoteCursorOverlay {
  username: string;
  color: string;
  x: number;
  y: number;
}

export interface MapRenderOptions {
  mapId: number;
  map: MVMapData;
  bitmaps: TilesetBitmaps;
  flags: number[];
  parallaxImage: HTMLImageElement | null;
  characterImages: Map<string, HTMLImageElement>;
  system: MVSystem | null;
  animationFrame: number;
  showGrid: boolean;
  showRegions: boolean;
  mode: 'map' | 'event' | 'region';
  selectedEventId: number | null;
  previewCells?: { x: number; y: number }[];
  previewColor?: string;
  dragGhost?: { x: number; y: number; event: MVMapEvent } | null;
  remoteCursors?: RemoteCursorOverlay[];
}

export function renderMapToCanvas(ctx: CanvasRenderingContext2D, opts: MapRenderOptions): void {
  const { map, bitmaps, flags, animationFrame } = opts;
  const { width, height, data } = map;
  const pixelW = width * TILE_SIZE;
  const pixelH = height * TILE_SIZE;
  const tableEdgeVirtualId = 10000;

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, 0, pixelW, pixelH);

  // Parallax backdrop
  if (map.parallaxShow && opts.parallaxImage && opts.parallaxImage.complete && opts.parallaxImage.naturalWidth > 0) {
    const pattern = ctx.createPattern(opts.parallaxImage, 'repeat');
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, pixelW, pixelH);
    }
  }

  // Collect lower & upper tile queues per cell (exact rpg_core.js _paintTiles order)
  const upperQueues: number[][] = new Array(width * height);

  // Pass 1: Lower layer (ground, lower objects, shadows, table edges)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const t0 = readTile(data, width, height, x, y, 0);
      const t1 = readTile(data, width, height, x, y, 1);
      const t2 = readTile(data, width, height, x, y, 2);
      const t3 = readTile(data, width, height, x, y, 3);
      const shadowBits = readTile(data, width, height, x, y, 4);
      const upperT1 = readTile(data, width, height, x, y - 1, 1);

      const lower: number[] = [];
      const upper: number[] = [];

      if (isHigherTile(flags, t0)) upper.push(t0);
      else lower.push(t0);

      if (isHigherTile(flags, t1)) upper.push(t1);
      else lower.push(t1);

      if (shadowBits > 0) lower.push(-shadowBits);

      if (isTableTile(flags, upperT1) && !isTableTile(flags, t1) && !isShadowingTile(t0)) {
        lower.push(tableEdgeVirtualId + upperT1);
      }

      if (isHigherTile(flags, t2)) upper.push(t2);
      else lower.push(t2);

      if (isHigherTile(flags, t3)) upper.push(t3);
      else lower.push(t3);

      const dx = x * TILE_SIZE;
      const dy = y * TILE_SIZE;
      for (const tid of lower) {
        if (tid < 0) drawShadow(ctx, -tid, dx, dy, TILE_SIZE);
        else if (tid >= tableEdgeVirtualId) drawTableEdge(ctx, bitmaps, upperT1, dx, dy, TILE_SIZE);
        else drawTile(ctx, bitmaps, flags, tid, dx, dy, TILE_SIZE, animationFrame);
      }
      upperQueues[y * width + x] = upper;
    }
  }

  // Pass 2: Start positions & Map Events (between lower & upper layers!)
  drawStartBadges(ctx, opts);

  for (const ev of map.events) {
    if (!ev) continue;
    drawEventSprite(ctx, ev, opts);
  }

  if (opts.dragGhost) {
    ctx.save();
    ctx.globalAlpha = 0.65;
    drawEventSprite(ctx, { ...opts.dragGhost.event, x: opts.dragGhost.x, y: opts.dragGhost.y }, opts);
    ctx.strokeStyle = '#818cf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(opts.dragGhost.x * TILE_SIZE + 1, opts.dragGhost.y * TILE_SIZE + 1, TILE_SIZE - 2, TILE_SIZE - 2);
    ctx.restore();
  }

  // Pass 3: Upper layer (higher priority ★ tiles drawn on top of events)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const upper = upperQueues[y * width + x];
      if (upper.length === 0) continue;
      const dx = x * TILE_SIZE;
      const dy = y * TILE_SIZE;
      for (const tid of upper) {
        drawTile(ctx, bitmaps, flags, tid, dx, dy, TILE_SIZE, animationFrame);
      }
    }
  }

  // Pass 4: Region overlay
  if (opts.showRegions || opts.mode === 'region') {
    ctx.font = 'bold 16px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const reg = readTile(data, width, height, x, y, 5);
        if (reg <= 0) continue;
        const dx = x * TILE_SIZE;
        const dy = y * TILE_SIZE;
        ctx.fillStyle = regionColor(reg);
        ctx.fillRect(dx, dy, TILE_SIZE, TILE_SIZE);
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.lineWidth = 1;
        ctx.strokeRect(dx + 0.5, dy + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
        ctx.fillStyle = '#000';
        ctx.fillText(String(reg), dx + TILE_SIZE / 2 + 1, dy + TILE_SIZE / 2 + 1);
        ctx.fillStyle = '#fff';
        ctx.fillText(String(reg), dx + TILE_SIZE / 2, dy + TILE_SIZE / 2);
      }
    }
  }

  // Grid overlay
  if (opts.showGrid || opts.mode === 'event') {
    ctx.strokeStyle = opts.mode === 'event' ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= width; x++) {
      ctx.moveTo(x * TILE_SIZE + 0.5, 0);
      ctx.lineTo(x * TILE_SIZE + 0.5, pixelH);
    }
    for (let y = 0; y <= height; y++) {
      ctx.moveTo(0, y * TILE_SIZE + 0.5);
      ctx.lineTo(pixelW, y * TILE_SIZE + 0.5);
    }
    ctx.stroke();
  }

  // Event selection boxes (in event mode)
  if (opts.mode === 'event') {
    for (const ev of map.events) {
      if (!ev) continue;
      const dx = ev.x * TILE_SIZE;
      const dy = ev.y * TILE_SIZE;
      const isSelected = ev.id === opts.selectedEventId;
      ctx.fillStyle = isSelected ? 'rgba(99,102,241,0.3)' : 'rgba(255,255,255,0.12)';
      ctx.fillRect(dx + 2, dy + 2, TILE_SIZE - 4, TILE_SIZE - 4);
      ctx.strokeStyle = isSelected ? '#818cf8' : 'rgba(255,255,255,0.75)';
      ctx.lineWidth = isSelected ? 3 : 2;
      ctx.strokeRect(dx + 2, dy + 2, TILE_SIZE - 4, TILE_SIZE - 4);
    }
  }

  // Tool preview overlay (rect / ellipse)
  if (opts.previewCells && opts.previewCells.length > 0) {
    ctx.fillStyle = opts.previewColor ?? 'rgba(99, 102, 241, 0.35)';
    ctx.strokeStyle = 'rgba(129, 140, 248, 0.9)';
    ctx.lineWidth = 1;
    for (const c of opts.previewCells) {
      if (c.x < 0 || c.x >= width || c.y < 0 || c.y >= height) continue;
      ctx.fillRect(c.x * TILE_SIZE, c.y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
      ctx.strokeRect(c.x * TILE_SIZE + 0.5, c.y * TILE_SIZE + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
    }
  }

  // Live remote collaboration cursors
  if (opts.remoteCursors && opts.remoteCursors.length > 0) {
    ctx.font = 'bold 11px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const cur of opts.remoteCursors) {
      if (cur.x < 0 || cur.x >= width || cur.y < 0 || cur.y >= height) continue;
      const dx = cur.x * TILE_SIZE;
      const dy = cur.y * TILE_SIZE;
      ctx.strokeStyle = cur.color;
      ctx.lineWidth = 3;
      ctx.strokeRect(dx + 1.5, dy + 1.5, TILE_SIZE - 3, TILE_SIZE - 3);
      const label = cur.username.slice(0, 14);
      const tw = ctx.measureText(label).width;
      const pillW = tw + 8;
      const pillH = 16;
      const py = dy >= pillH + 2 ? dy - pillH - 2 : dy + TILE_SIZE + 2;
      const px = Math.min(dx, Math.max(0, pixelW - pillW));
      ctx.fillStyle = cur.color;
      ctx.fillRect(px, py, pillW, pillH);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, px + 4, py + pillH / 2 + 0.5);
    }
  }
}

function drawEventSprite(ctx: CanvasRenderingContext2D, ev: MVMapEvent, opts: MapRenderOptions): void {
  const page = ev.pages?.[0];
  if (!page) return;
  const imgInfo = page.image;
  const dx = ev.x * TILE_SIZE;
  const dy = ev.y * TILE_SIZE;

  if (imgInfo.tileId > 0) {
    drawTile(ctx, opts.bitmaps, opts.flags, imgInfo.tileId, dx, dy, TILE_SIZE, opts.animationFrame);
    return;
  }
  if (!imgInfo.characterName) return;

  const charImg = opts.characterImages.get(imgInfo.characterName);
  if (!charImg || !charImg.complete || charImg.naturalWidth === 0) return;

  const single = isSingleCharacterSheet(imgInfo.characterName);
  const pw = single ? charImg.naturalWidth / 3 : charImg.naturalWidth / 12;
  const ph = single ? charImg.naturalHeight / 4 : charImg.naturalHeight / 8;
  const idx = single ? 0 : imgInfo.characterIndex;
  const dirRow = imgInfo.direction === 4 ? 1 : imgInfo.direction === 6 ? 2 : imgInfo.direction === 8 ? 3 : 0;
  const pat = Math.max(0, Math.min(2, imgInfo.pattern ?? 1));

  const sx = ((idx % 4) * 3 + pat) * pw;
  const sy = (Math.floor(idx / 4) * 4 + dirRow) * ph;
  const drawX = dx + (TILE_SIZE - pw) / 2;
  const drawY = dy + TILE_SIZE - ph;

  ctx.drawImage(charImg, sx, sy, pw, ph, drawX, drawY, pw, ph);
}

function drawStartBadges(ctx: CanvasRenderingContext2D, opts: MapRenderOptions): void {
  const sys = opts.system;
  if (!sys) return;
  const entries: { label: string; color: string; mapId: number; x: number; y: number }[] = [
    { label: 'S', color: '#10b981', mapId: sys.startMapId, x: sys.startX, y: sys.startY },
    { label: 'B', color: '#0ea5e9', mapId: sys.boat?.startMapId ?? 0, x: sys.boat?.startX ?? 0, y: sys.boat?.startY ?? 0 },
    { label: 'Sh', color: '#3b82f6', mapId: sys.ship?.startMapId ?? 0, x: sys.ship?.startX ?? 0, y: sys.ship?.startY ?? 0 },
    { label: 'A', color: '#f59e0b', mapId: sys.airship?.startMapId ?? 0, x: sys.airship?.startX ?? 0, y: sys.airship?.startY ?? 0 },
  ];

  ctx.font = 'bold 14px ui-sans-serif, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const e of entries) {
    if (e.mapId !== opts.mapId) continue;
    const dx = e.x * TILE_SIZE;
    const dy = e.y * TILE_SIZE;
    ctx.fillStyle = e.color;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(dx + 6, dy + 6, TILE_SIZE - 12, TILE_SIZE - 12);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(dx + 6, dy + 6, TILE_SIZE - 12, TILE_SIZE - 12);
    ctx.fillStyle = '#0f172a';
    ctx.fillText(e.label, dx + TILE_SIZE / 2, dy + TILE_SIZE / 2);
  }
}
