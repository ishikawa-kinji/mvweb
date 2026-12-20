import { useEffect, useRef, useState } from 'react';
import { readTile, TILE_SIZE } from '../mvTilemap';
import {
  applyBrushStamp,
  applyFloodFill,
  applyRegionStamp,
  applyShape,
  eraseTileAt,
  eyedropTile,
  getEllipseCells,
  getRectCells,
  toggleShadowQuadrant,
  type ExplicitLayer,
} from '../mapTools';
import { renderMapToCanvas, type RemoteCursorOverlay, type TilesetBitmaps } from '../tileRenderer';
import type { MVSystem } from '../../database/types';
import type { MVMapData, MVMapEvent } from '../../events/types';
import type { MapEditorMode } from '../pluginHooks';

export type DrawTool = 'pen' | 'rect' | 'ellipse' | 'fill' | 'eraser' | 'eyedrop' | 'shadow';

export function MapCanvas({
  mapId,
  map,
  bitmaps,
  flags,
  parallaxImage,
  characterImages,
  system,
  animationFrame,
  zoom,
  showGrid,
  showRegions,
  mode,
  tool,
  layer,
  brush,
  regionId,
  selectedEventId,
  canEdit,
  onSelectEvent,
  onOpenEvent,
  onMoveEvent,
  onCommitData,
  onEyedrop,
  onContextMenuAt,
  remoteCursors,
  onHoverTile,
  onZoomChange,
}: {
  mapId: number;
  map: MVMapData;
  bitmaps: TilesetBitmaps;
  flags: number[];
  parallaxImage: HTMLImageElement | null;
  characterImages: Map<string, HTMLImageElement>;
  system: MVSystem | null;
  animationFrame: number;
  zoom: number;
  showGrid: boolean;
  showRegions: boolean;
  mode: MapEditorMode;
  tool: DrawTool;
  layer: ExplicitLayer;
  brush: number[][];
  regionId: number;
  selectedEventId: number | null;
  canEdit: boolean;
  onSelectEvent: (id: number | null) => void;
  onOpenEvent: (x: number, y: number, event: MVMapEvent | null) => void;
  onMoveEvent: (id: number, x: number, y: number) => void;
  onCommitData: (nextData: number[]) => void;
  onEyedrop: (value: number) => void;
  onContextMenuAt: (clientX: number, clientY: number, tileX: number, tileY: number, ev: MVMapEvent | null) => void;
  remoteCursors?: RemoteCursorOverlay[];
  onHoverTile?: (pos: { x: number; y: number } | null) => void;
  onZoomChange?: (nextZoom: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const panStateRef = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const [strokeData, setStrokeData] = useState<number[] | null>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurr, setDragCurr] = useState<{ x: number; y: number } | null>(null);
  const [dragEvent, setDragEvent] = useState<{ ev: MVMapEvent; x: number; y: number } | null>(null);

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const onZoomChangeRef = useRef(onZoomChange);
  onZoomChangeRef.current = onZoomChange;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setSpaceHeld(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceHeld(false);
    };
    const onBlur = () => setSpaceHeld(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey) || !onZoomChangeRef.current) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.25 : -0.25;
      const next = Math.max(0.5, Math.min(2, Math.round((zoomRef.current + delta) * 100) / 100));
      if (next !== zoomRef.current) onZoomChangeRef.current(next);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const activeData = strokeData ?? map.data;

  const previewCells =
    dragStart && dragCurr && (tool === 'rect' || tool === 'ellipse') && mode !== 'event'
      ? tool === 'rect'
        ? getRectCells(dragStart.x, dragStart.y, dragCurr.x, dragCurr.y)
        : getEllipseCells(dragStart.x, dragStart.y, dragCurr.x, dragCurr.y)
      : hover && mode !== 'event'
        ? [{ x: hover.x, y: hover.y }]
        : [];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderMapToCanvas(ctx, {
      mapId,
      map: { ...map, data: activeData },
      bitmaps,
      flags,
      parallaxImage,
      characterImages,
      system,
      animationFrame,
      showGrid,
      showRegions,
      mode,
      selectedEventId,
      previewCells,
      previewColor:
        tool === 'eraser'
          ? 'rgba(244,63,94,0.35)'
          : mode === 'region'
            ? 'rgba(16,185,129,0.35)'
            : 'rgba(99,102,241,0.3)',
      dragGhost: dragEvent ? { x: dragEvent.x, y: dragEvent.y, event: dragEvent.ev } : null,
      remoteCursors,
    });
  }, [
    mapId,
    map,
    activeData,
    bitmaps,
    flags,
    parallaxImage,
    characterImages,
    system,
    animationFrame,
    showGrid,
    showRegions,
    mode,
    selectedEventId,
    tool,
    dragEvent,
    previewCells,
    remoteCursors,
  ]);

  const coordsFromEvent = (e: React.PointerEvent | React.MouseEvent) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const py = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const x = Math.max(0, Math.min(map.width - 1, Math.floor(px / TILE_SIZE)));
    const y = Math.max(0, Math.min(map.height - 1, Math.floor(py / TILE_SIZE)));
    const subX = (px % TILE_SIZE) >= TILE_SIZE / 2 ? 1 : 0;
    const subY = (py % TILE_SIZE) >= TILE_SIZE / 2 ? 1 : 0;
    const shadowBit = 1 << (subY * 2 + subX);
    return { x, y, shadowBit };
  };

  const eventAt = (x: number, y: number): MVMapEvent | null => {
    for (const ev of map.events) {
      if (ev && ev.x === x && ev.y === y) return ev;
    }
    return null;
  };

  const applyPoint = (base: number[], x: number, y: number, shadowBit: number, isRightClick: boolean): number[] => {
    if (mode === 'region') {
      if (tool === 'eraser' || isRightClick) return eraseTileAt(base, map.width, map.height, x, y, 'region');
      return applyRegionStamp(base, map.width, map.height, x, y, regionId);
    }
    if (tool === 'shadow') {
      return toggleShadowQuadrant(base, map.width, map.height, x, y, shadowBit, isRightClick);
    }
    if (tool === 'eraser') {
      return eraseTileAt(base, map.width, map.height, x, y, 'map', layer);
    }
    return applyBrushStamp(base, map.width, map.height, x, y, brush, layer);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 1 || (spaceHeld && e.button === 0)) {
      const sc = scrollRef.current;
      if (sc) {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        panStateRef.current = { x: e.clientX, y: e.clientY, left: sc.scrollLeft, top: sc.scrollTop };
        setIsPanning(true);
      }
      return;
    }
    if (e.button !== 0) return;
    const { x, y, shadowBit } = coordsFromEvent(e);

    if (e.altKey || tool === 'eyedrop') {
      const picked = eyedropTile(map.data, map.width, map.height, x, y, mode === 'region' ? 'region' : 'map');
      onEyedrop(picked);
      return;
    }

    if (mode === 'event') {
      const ev = eventAt(x, y);
      onSelectEvent(ev ? ev.id : null);
      if (ev && canEdit) {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragEvent({ ev, x, y });
      }
      return;
    }

    if (!canEdit) return;
    e.currentTarget.setPointerCapture(e.pointerId);

    if (tool === 'fill') {
      const next = applyFloodFill(
        map.data,
        map.width,
        map.height,
        x,
        y,
        brush[0]?.[0] ?? 0,
        layer,
        mode === 'region' ? 'region' : 'map',
        regionId,
      );
      if (next !== map.data) onCommitData(next);
      return;
    }

    if (tool === 'rect' || tool === 'ellipse') {
      setDragStart({ x, y });
      setDragCurr({ x, y });
      return;
    }

    const next = applyPoint(map.data, x, y, shadowBit, false);
    setStrokeData(next);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (panStateRef.current && scrollRef.current) {
      const dx = e.clientX - panStateRef.current.x;
      const dy = e.clientY - panStateRef.current.y;
      scrollRef.current.scrollLeft = panStateRef.current.left - dx;
      scrollRef.current.scrollTop = panStateRef.current.top - dy;
      return;
    }
    const { x, y, shadowBit } = coordsFromEvent(e);
    setHover({ x, y });
    onHoverTile?.({ x, y });

    if (dragEvent) {
      if (dragEvent.x !== x || dragEvent.y !== y) {
        setDragEvent({ ...dragEvent, x, y });
      }
      return;
    }

    if (dragStart && (tool === 'rect' || tool === 'ellipse')) {
      setDragCurr({ x, y });
      return;
    }

    if (strokeData && canEdit && (tool === 'pen' || tool === 'eraser' || tool === 'shadow')) {
      setStrokeData((prev) => (prev ? applyPoint(prev, x, y, shadowBit, false) : prev));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (panStateRef.current) {
      panStateRef.current = null;
      setIsPanning(false);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      return;
    }
    if (dragEvent) {
      if (dragEvent.x !== dragEvent.ev.x || dragEvent.y !== dragEvent.ev.y) {
        const occupied = eventAt(dragEvent.x, dragEvent.y);
        if (!occupied) {
          onMoveEvent(dragEvent.ev.id, dragEvent.x, dragEvent.y);
        }
      }
      setDragEvent(null);
      return;
    }

    if (dragStart && dragCurr && (tool === 'rect' || tool === 'ellipse')) {
      const cells =
        tool === 'rect'
          ? getRectCells(dragStart.x, dragStart.y, dragCurr.x, dragCurr.y)
          : getEllipseCells(dragStart.x, dragStart.y, dragCurr.x, dragCurr.y);
      const next = applyShape(
        map.data,
        map.width,
        map.height,
        cells,
        dragStart.x,
        dragStart.y,
        dragCurr.x,
        dragCurr.y,
        brush,
        layer,
        mode === 'region' ? 'region' : 'map',
        regionId,
        false,
      );
      onCommitData(next);
      setDragStart(null);
      setDragCurr(null);
      return;
    }

    if (strokeData) {
      onCommitData(strokeData);
      setStrokeData(null);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (mode !== 'event') return;
    const { x, y } = coordsFromEvent(e);
    onOpenEvent(x, y, eventAt(x, y));
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const { x, y } = coordsFromEvent(e);
    onContextMenuAt(e.clientX, e.clientY, x, y, eventAt(x, y));
  };

  const hoverRegion = hover ? readTile(activeData, map.width, map.height, hover.x, hover.y, 5) : 0;
  const hoverTile0 = hover ? readTile(activeData, map.width, map.height, hover.x, hover.y, 0) : 0;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-950">
      <div ref={scrollRef} className="flex-1 overflow-auto p-6">
        <div className="inline-block shadow-2xl ring-1 ring-slate-700/80">
          <canvas
            ref={canvasRef}
            width={map.width * TILE_SIZE}
            height={map.height * TILE_SIZE}
            style={{
              width: map.width * TILE_SIZE * zoom,
              height: map.height * TILE_SIZE * zoom,
              imageRendering: 'pixelated',
            }}
            className={`block select-none ${isPanning ? 'cursor-grabbing' : spaceHeld ? 'cursor-grab' : 'cursor-crosshair'}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => {
              setHover(null);
              onHoverTile?.(null);
              if (strokeData) {
                onCommitData(strokeData);
                setStrokeData(null);
              }
            }}
            onDoubleClick={handleDoubleClick}
            onContextMenu={handleContextMenu}
          />
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between border-t border-slate-800 bg-slate-900 px-3 py-1 font-mono text-[11px] text-slate-400">
        <div className="flex items-center gap-4">
          <span>
            Map #{String(mapId).padStart(3, '0')} ({map.width}×{map.height})
          </span>
          {hover && (
            <span>
              X:{hover.x} Y:{hover.y}
            </span>
          )}
          {hover && (
            <span>
              L0:{hoverTile0} · R:{hoverRegion}
            </span>
          )}
        </div>
        <span>{Math.round(zoom * 100)}%</span>
      </div>
    </div>
  );
}
