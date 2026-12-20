# Phase 4 Walkthrough — Map-Editor (Exakte visuelle Parität)

Phase 4 von `mvweb` wurde gemäß [Spezifikation.md](../Spezifikation.md) und [architecture.md](architecture.md) umgesetzt und verifiziert.

---

## 1. Was umgesetzt wurde

### Backend: Sicheres Map-Löschen (`src/internal/projects/`, `src/internal/api/`)
- **`DeleteMapFile` in [scanner.go](../src/internal/projects/scanner.go):** Erlaubt ausschließlich Dateinamen nach dem Muster `^Map\d{3}\.json$`, geschützt durch `SafeJoin`.
- **`DELETE /api/v1/projects/{projectId}/data/{filename}`** in [project_handlers.go](../src/internal/api/project_handlers.go) & [server.go](../src/internal/api/server.go) (erfordert `editor`/`admin` + CSRF-Header).
- **Tests:** Erweitert in [api_test.go](../src/internal/api/api_test.go) (`System.json`-Ablehnung `400`, Viewer-Ablehnung `403`, Erstellen + Löschen von `Map099.json` `200`).

### Exakte RPG-Maker-MV-Tilemap-Engine (`src/web/src/features/mapeditor/`)
Direkt aus `projects/Project1/js/rpg_core.js` portiert, um **pixelgenaue visuelle Parität** mit RPG Maker MV 1.6.3 sicherzustellen:
- **[mvTilemap.ts](../src/web/src/features/mapeditor/mvTilemap.ts):**
  - Alle Tile-ID-Grenzen (`B`–`E`, `A5`, `A1`–`A4`, `MAX = 8192`) und Classifier (`isAutotile`, `isTileA1..A5`, `isWaterTile`, `isWaterfallTile`, `isShadowingTile`, `isRoofTile`, `isWallTopTile`, `isWallSideTile`, `isHigherTile`, `isTableTile`).
  - Exakte Lookup-Tabellen aus `rpg_core.js`: `FLOOR_AUTOTILE_TABLE` (48 Einträge), `WALL_AUTOTILE_TABLE` (16 Einträge), `WATERFALL_AUTOTILE_TABLE` (4 Einträge).
  - **Autotile-Shape-Solver (`computeAutotileShape` & `recalcAutotilesAround`):** Behandelt Map-Ränder als verbunden (bündige Ränder wie in MV), berechnet Floor- (0–47), Wall- (0–15) und Waterfall-Shapes (0–3) sowie 8-Nachbarschafts-Updates.
- **[tileRenderer.ts](../src/web/src/features/mapeditor/tileRenderer.ts):**
  - 4-Pass-Canvas-2D-Renderer nach MV-`_paintTiles`-Reihenfolge:
    1. Parallax-Hintergrund & Lower-Layer (Boden, untere Objekte, 24×24-Schatten `rgba(0,0,0,0.5)` und geteilte **Tischkanten** via `isTable && (qsy === 1 || qsy === 5)`).
    2. Startpositionen (`Player`, `Boat`, `Ship`, `Airship`) & Map-Events (inkl. `$`-Single-Character-Regel, Blickrichtung & Pattern).
    3. Upper-Layer (`★`-Higher-Priority-Tiles **über** den Events).
    4. Optionale Overlays (Raster, Regionen `1–255`, Live-Drag-Vorschauen).
  - Optional aktivierbare Wasser-/Wasserfall-Animation (`A1`).
- **[mapTools.ts](../src/web/src/features/mapeditor/mapTools.ts):**
  - Reines, unveränderliches Tool-API: `applyBrushStamp` (inkl. Multi-Tile-Auswahl aus B–E), `applyRegionStamp`, `eraseTileAt`, `toggleShadowQuadrant` (24×24-Quadranten auf Layer `z=4`), `applyShape` (Rechteck & Ellipse), `applyFloodFill` (4-Wege-BFS auf `isSameKindTile`), `eyedropTile`, `resizeMapData` (erhält alle 6 Layer beim Resize) und automatischer Wand-Schlagschatten.
- **[pluginHooks.ts](../src/web/src/features/mapeditor/pluginHooks.ts):**
  - Vorbereiteter **Editor-Plugin-Hook** (`mapContextMenuRegistry`, global exponiert unter `window.__mvwebEditorHooks.mapContextMenu`), über den spätere Editor-Plugins eigene Einträge in das Rechtsklick-Kontextmenü einhängen können.

### Flexible UI, Werkzeuge & Interaktionen (`src/web/src/features/mapeditor/components/`)
- **`MapEditorWorkspace.tsx`:**
  - **Größenveränderbare & einzeln ein-/ausblendbare Split-Panes** (vertikaler Splitter zwischen linker Leiste und Canvas, horizontaler Splitter zwischen Tileset-Palette und Map-Baum; beide Panels einzeln über Toolbar umschaltbar).
  - Modus-Umschalter: **Map-Edit**, **Event-Edit**, **Region-Overlay**.
  - Werkzeuge: **Stift**, **Rechteck**, **Ellipse**, **Flood-Fill**, **Radierer**, **Pipette (`Alt+Klick`)**, **Schatten-Stift** + Layer-Wahl (`Auto` / `L1`–`L4`).
  - **Undo/Redo-Stack** (`Ctrl+Z` / `Ctrl+Y` / `Ctrl+Shift+Z`, bis zu 50 Schritte), Zoom (`50 %`–`200 %`), Raster, Wasser-Animation.
  - Speichert geänderte Map, `MapInfos.json` und/oder `System.json` deterministisch MV-normalisiert.
- **`TilesetPalette.tsx`:** Tabs **`A`, `B`, `C`, `D`, `E`, `R`** mit exaktem 8-Spalten-MV-Layout und **Drag-Multi-Tile-Auswahl** auf `B`–`E`.
- **`MapTreePanel.tsx` & `MapPropertiesModal.tsx`:** Aufklappbarer `MapInfos.json`-Baum, *Neue Map*, *Map-Eigenschaften* (inkl. Resize, Tileset, Parallax, Autoplay BGM/BGS) und *Map löschen*.
- **`MapCanvas.tsx` & `EventEditModal.tsx`:** Doppelklick auf Events öffnet direkt den **visuellen Block-Event-Editor aus Phase 3**; Events lassen sich per **Drag & Drop** verschieben (inkl. Ghost-Vorschau).
- **`MapContextMenu.tsx`:** Rechtsklick-Kontextmenü mit *Set Starting Position* (Player, Boat, Ship, Airship), *Copy / Cut / Paste* von Events (**Map-übergreifend**), *Neu / Bearbeiten / Löschen* und eingebundenen **Editor-Plugin-Hook-Einträgen**.

### Workspace & i18n
- Aktiviert als Sidebar-Tab **Map-Editor** in [ProjectWorkspacePage.tsx](../src/web/src/features/projects/ProjectWorkspacePage.tsx) (inkl. Dirty-Indikator).
- Vollständige DE/EN-Übersetzungen in `de.ts` und `en.ts`.

---

## 2. Verifikation & Testergebnisse

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| Bun Unit-Tests (Event-Converter + Autotile-Solver & Map-Tools) | `cd src/web; bun test` | **PASS** (8/8 Tests, 31 `expect()`-Checks in 14 ms) |
| Frontend Typecheck | `cd src/web; bun run typecheck` | **PASS** (0 Fehler) |
| Frontend Production Build | `cd src/web; bun run build` | **PASS** (`src/internal/webui/dist/`, 1.82s) |
| Go Unit- & Integrationstests | `cd src; go test ./...` | **PASS** (inkl. Map-DELETE-Endpoint-Tests) |
| CGo-freier Single-Binary-Build | `cd src; $env:CGO_ENABLED="0"; go build -o ..\mvweb.exe .\cmd\mvweb` | **PASS** |
| Testprojekt `projects/Project1` | `git status --porcelain` | **sauber** |
