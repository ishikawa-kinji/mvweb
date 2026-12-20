import { useEffect, useRef, useState } from 'react';
import {
  palettePreviewShape,
  TILE_ID_A1,
  TILE_ID_A2,
  TILE_ID_A3,
  TILE_ID_A4,
  TILE_ID_A5,
  TILE_ID_B,
  TILE_ID_C,
  TILE_ID_D,
  TILE_ID_E,
} from '../mvTilemap';
import { drawTile, regionColor, type TilesetBitmaps } from '../tileRenderer';

export type PaletteTab = 'A' | 'B' | 'C' | 'D' | 'E' | 'R';

const COLS = 8;
const CELL = 32;

function buildTabATiles(): number[] {
  const tiles: number[] = [];
  for (let k = 0; k < 16; k++) tiles.push(TILE_ID_A1 + k * 48);
  for (let k = 0; k < 32; k++) tiles.push(TILE_ID_A2 + k * 48);
  for (let k = 0; k < 32; k++) tiles.push(TILE_ID_A3 + k * 48);
  for (let k = 0; k < 48; k++) tiles.push(TILE_ID_A4 + k * 48);
  for (let i = 0; i < 128; i++) tiles.push(TILE_ID_A5 + i);
  return tiles;
}

function buildNormalTabTiles(base: number): number[] {
  // MV arranges a 768x768 sheet (16x16 tiles) into an 8x32 palette: left 8 cols, then right 8 cols
  const tiles: number[] = [];
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 8; col++) tiles.push(base + row * 8 + col);
  }
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 8; col++) tiles.push(base + 128 + row * 8 + col);
  }
  return tiles;
}

const TAB_A_TILES = buildTabATiles();
const TAB_TILES: Record<Exclude<PaletteTab, 'R'>, number[]> = {
  A: TAB_A_TILES,
  B: buildNormalTabTiles(TILE_ID_B),
  C: buildNormalTabTiles(TILE_ID_C),
  D: buildNormalTabTiles(TILE_ID_D),
  E: buildNormalTabTiles(TILE_ID_E),
};

export function TilesetPalette({
  tab,
  onTabChange,
  bitmaps,
  flags,
  brush,
  onSelectBrush,
  regionId,
  onSelectRegion,
  animationFrame,
}: {
  tab: PaletteTab;
  onTabChange: (t: PaletteTab) => void;
  bitmaps: TilesetBitmaps;
  flags: number[];
  brush: number[][];
  onSelectBrush: (next: number[][]) => void;
  regionId: number;
  onSelectRegion: (r: number) => void;
  animationFrame: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragEnd, setDragEnd] = useState<{ x: number; y: number } | null>(null);

  const tiles = tab === 'R' ? [] : TAB_TILES[tab];
  const rows = tab === 'R' ? 32 : Math.ceil(tiles.length / COLS);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (tab === 'R') {
      ctx.font = 'bold 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let r = 0; r < 256; r++) {
        const cx = r % COLS;
        const cy = Math.floor(r / COLS);
        const dx = cx * CELL;
        const dy = cy * CELL;
        if (r === 0) {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(dx, dy, CELL, CELL);
        } else {
          ctx.fillStyle = regionColor(r);
          ctx.fillRect(dx, dy, CELL, CELL);
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.strokeRect(dx + 0.5, dy + 0.5, CELL - 1, CELL - 1);
        ctx.fillStyle = '#fff';
        ctx.fillText(String(r), dx + CELL / 2, dy + CELL / 2);

        if (r === regionId) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.strokeRect(dx + 1, dy + 1, CELL - 2, CELL - 2);
          ctx.lineWidth = 1;
        }
      }
      return;
    }

    // Subtle checkerboard backdrop for transparent B-E tiles
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < COLS; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#111827' : '#0b1120';
        ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
      }
    }

    for (let i = 0; i < tiles.length; i++) {
      const baseId = tiles[i];
      const previewId = baseId + palettePreviewShape(baseId);
      const dx = (i % COLS) * CELL;
      const dy = Math.floor(i / COLS) * CELL;
      drawTile(ctx, bitmaps, flags, previewId, dx, dy, CELL, animationFrame);
    }

    // Draw current selection rectangle
    const activeTile = brush[0]?.[0];
    if (dragStart && dragEnd && tab !== 'A') {
      const x0 = Math.min(dragStart.x, dragEnd.x);
      const y0 = Math.min(dragStart.y, dragEnd.y);
      const x1 = Math.max(dragStart.x, dragEnd.x);
      const y1 = Math.max(dragStart.y, dragEnd.y);
      ctx.strokeStyle = '#818cf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(x0 * CELL + 1, y0 * CELL + 1, (x1 - x0 + 1) * CELL - 2, (y1 - y0 + 1) * CELL - 2);
    } else if (activeTile !== undefined) {
      const idx = tiles.indexOf(activeTile);
      if (idx >= 0) {
        const x0 = idx % COLS;
        const y0 = Math.floor(idx / COLS);
        const bw = brush[0]?.length ?? 1;
        const bh = brush.length;
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2;
        ctx.strokeRect(x0 * CELL + 1, y0 * CELL + 1, bw * CELL - 2, bh * CELL - 2);
      }
    }
  }, [tab, bitmaps, flags, tiles, rows, brush, regionId, animationFrame, dragStart, dragEnd]);

  const cellAt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(COLS - 1, Math.floor(((e.clientX - rect.left) / rect.width) * COLS)));
    const y = Math.max(0, Math.min(rows - 1, Math.floor(((e.clientY - rect.top) / rect.height) * rows)));
    return { x, y };
  };

  const commitDrag = (start: { x: number; y: number }, end: { x: number; y: number }) => {
    if (tab === 'R') {
      onSelectRegion(end.y * COLS + end.x);
      return;
    }
    if (tab === 'A') {
      const idx = end.y * COLS + end.x;
      if (idx >= 0 && idx < tiles.length) onSelectBrush([[tiles[idx]]]);
      return;
    }
    const x0 = Math.min(start.x, end.x);
    const y0 = Math.min(start.y, end.y);
    const x1 = Math.max(start.x, end.x);
    const y1 = Math.max(start.y, end.y);
    const nextBrush: number[][] = [];
    for (let y = y0; y <= y1; y++) {
      const row: number[] = [];
      for (let x = x0; x <= x1; x++) {
        row.push(tiles[y * COLS + x] ?? 0);
      }
      nextBrush.push(row);
    }
    onSelectBrush(nextBrush);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-900/80">
      <div className="flex shrink-0 border-b border-slate-800 bg-slate-950/70 p-1">
        {(['A', 'B', 'C', 'D', 'E', 'R'] as PaletteTab[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => onTabChange(k)}
            className={`flex-1 rounded py-1 text-xs font-semibold transition ${
              tab === k
                ? k === 'R'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
            }`}
          >
            {k}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-auto p-1.5">
        <canvas
          ref={canvasRef}
          width={COLS * CELL}
          height={rows * CELL}
          onPointerDown={(e) => {
            const c = cellAt(e);
            setDragStart(c);
            setDragEnd(c);
            if (tab === 'R' || tab === 'A') {
              commitDrag(c, c);
            }
          }}
          onPointerMove={(e) => {
            if (!dragStart || tab === 'A' || tab === 'R') return;
            setDragEnd(cellAt(e));
          }}
          onPointerUp={(e) => {
            if (!dragStart) return;
            const c = cellAt(e);
            commitDrag(dragStart, c);
            setDragStart(null);
            setDragEnd(null);
          }}
          onPointerLeave={() => {
            if (dragStart && dragEnd) {
              commitDrag(dragStart, dragEnd);
            }
            setDragStart(null);
            setDragEnd(null);
          }}
          className="mx-auto block cursor-crosshair rounded border border-slate-800"
          style={{ width: COLS * CELL, imageRendering: 'pixelated' }}
        />
      </div>
    </div>
  );
}
