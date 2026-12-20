# Phase 7 Walkthrough — Vollbreite, Ergonomie, Event-Ausbau & Deployment

Phase 7 setzt alle sechs Polish- und Ergonomie-Pakete um: volle horizontale Flächennutzung inkl. einklappbarer Sidebar und Auto-Fill-Grids, Tastatur-/Browser-Schutz (`Ctrl+S`, `beforeunload`, `?tab=…`), Map-Editor-Komfort (`Ctrl+Scroll`-Zoom, Panning, Shortcuts), Ausbau des Event-Editors (Copy/Paste, Undo/Redo & **22 weitere MV-Befehle** → gesamt **57**), Kollaborations-/Auto-Commit-Feinschliff sowie Vite Code-Splitting und Docker-Deployment.

---

## 1. Volle horizontale Breite, einklappbare Sidebar & Auto-Fill-Grids
- [AppShell.tsx](file:///d:/Projects/mvweb/src/web/src/layouts/AppShell.tsx), [CollabWidgets.tsx](file:///d:/Projects/mvweb/src/web/src/features/collab/CollabWidgets.tsx), [ProjectBrowserPage.tsx](file:///d:/Projects/mvweb/src/web/src/features/projects/ProjectBrowserPage.tsx), [AdminPage.tsx](file:///d:/Projects/mvweb/src/web/src/features/admin/AdminPage.tsx), [ProjectWorkspacePage.tsx](file:///d:/Projects/mvweb/src/web/src/features/projects/ProjectWorkspacePage.tsx): Alle `max-w-[1600px]`- und `max-w-6xl`-Grenzen entfernt → 100 % Viewport-Breite auf jedem Display.
- **Einklappbare Projekt-Sidebar** (`md:w-56` ↔ `md:w-14` Icon-Leiste mit Tooltips & Dirty-Indikator), gespeichert in `localStorage` (`mvweb.sidebarCollapsed`).
- **Auto-Fill-Grids:** Projekt-Browser (`minmax(320px, 1fr)`) und Bild-Raster im [ResourceManagerView.tsx](file:///d:/Projects/mvweb/src/web/src/features/assets/ResourceManagerView.tsx) (`minmax(175px, 1fr)`).
- **Map-Editor Viewport-Höhe:** `h-[calc(100vh-116px)] min-h-[520px]`, sodass Canvas und Statusleiste exakt ins Fenster passen.

---

## 2. Editor-Ergonomie (`Ctrl+S`, `beforeunload`, URL-Tab-State)
- **Tab-Persistenz in der URL:** `useSearchParams()` synchronisiert `?tab=<key>` in [ProjectWorkspacePage.tsx](file:///d:/Projects/mvweb/src/web/src/features/projects/ProjectWorkspacePage.tsx).
- **`beforeunload`-Warnung:** Schützt vor versehentlichem Schließen bei ungespeicherten Änderungen in Map-, Database-, Event-, Plugin- oder Raw-JSON-Editor.
- **`Ctrl+S` / `Cmd+S`** in allen 5 Editoren: [MapEditorWorkspace.tsx](file:///d:/Projects/mvweb/src/web/src/features/mapeditor/MapEditorWorkspace.tsx), [DatabaseEditorView.tsx](file:///d:/Projects/mvweb/src/web/src/features/database/editors/DatabaseEditorView.tsx), [MapEventsWorkspace.tsx](file:///d:/Projects/mvweb/src/web/src/features/events/MapEventsWorkspace.tsx), [PluginManagerView.tsx](file:///d:/Projects/mvweb/src/web/src/features/plugins/PluginManagerView.tsx) und `DataFilesTab`.

---

## 3. Map-Editor-Komfort
- [MapCanvas.tsx](file:///d:/Projects/mvweb/src/web/src/features/mapeditor/components/MapCanvas.tsx):
  - **`Ctrl + Scroll` Zoom** (50 %–200 % in 25-%-Schritten).
  - **Panning** per **mittlerer Maustaste** oder **`Leertaste + Ziehen`** (`cursor-grab` / `cursor-grabbing`).
- [MapEditorWorkspace.tsx](file:///d:/Projects/mvweb/src/web/src/features/mapeditor/MapEditorWorkspace.tsx):
  - Tastenkürzel: `1`/`2`/`3` (Modi Map/Event/Region), `B` (Stift), `R` (Rechteck), `O` (Ellipse), `F` (Füllen), `E` (Radierer), `I` (Pipette), `H` (Schatten), `G` (Raster), `+`/`-`/`0` (Zoom).

---

## 4. Event-Editor-Ausbau
- [EventBlockList.tsx](file:///d:/Projects/mvweb/src/web/src/features/events/components/EventBlockList.tsx):
  - **Modulweite Block-Zwischenablage (Copy / Paste)** auch über Events, Seiten und Common Events hinweg (inkl. verschachtelter Container).
  - **Undo / Redo** (bis zu 40 Schritte) in der Block-Toolbar.
- [catalog.ts](file:///d:/Projects/mvweb/src/web/src/features/events/catalog.ts), [defaults.ts](file:///d:/Projects/mvweb/src/web/src/features/events/defaults.ts), [summary.ts](file:///d:/Projects/mvweb/src/web/src/features/events/summary.ts), [BlockEditModal.tsx](file:///d:/Projects/mvweb/src/web/src/features/events/components/BlockEditModal.tsx):
  - **22 weitere MV-Befehle** vollständig umgesetzt (35 → **57**): `211`, `212`, `213`, `214`, `224`, `225`, `232`, `233`, `234`, `236`, `243`, `244`, `246`, `251`, `311`, `312`, `313`, `314`, `351`, `352`, `353`, `354`.
  - Getestet in [converter.test.ts](file:///d:/Projects/mvweb/src/web/src/features/events/converter.test.ts).

---

## 5. Kollaboration & Auto-Commit-Feinschliff
- **Backend:** `POST /api/v1/projects/{projectId}/git/autocommit/flush` (`editor`+, CSRF) in [collab_handlers.go](file:///d:/Projects/mvweb/src/internal/api/collab_handlers.go) & [server.go](file:///d:/Projects/mvweb/src/internal/api/server.go), RBAC getestet in [api_test.go](file:///d:/Projects/mvweb/src/internal/api/api_test.go).
- **Frontend:**
  - Floating **`CollabToast`** bei `file_saved` und `autocommit` ([CollabContext.tsx](file:///d:/Projects/mvweb/src/web/src/features/collab/CollabContext.tsx), [CollabWidgets.tsx](file:///d:/Projects/mvweb/src/web/src/features/collab/CollabWidgets.tsx)).
  - **Dirty-Baseline-Sync** über `onFileSaved` in Map-, Event- und Database-Editor.
  - **Live-Countdown (`mm:ss`)** & Button **„Jetzt committen“** in [GitHistoryPanel.tsx](file:///d:/Projects/mvweb/src/web/src/features/collab/GitHistoryPanel.tsx).
- DE/EN-Übersetzungen in [de.ts](file:///d:/Projects/mvweb/src/web/src/i18n/de.ts) & [en.ts](file:///d:/Projects/mvweb/src/web/src/i18n/en.ts) aktualisiert.

---

## 6. Code-Splitting & Deployment-Packaging
- **Vite Code-Splitting** ([vite.config.ts](file:///d:/Projects/mvweb/src/web/vite.config.ts) & `React.lazy` in [ProjectWorkspacePage.tsx](file:///d:/Projects/mvweb/src/web/src/features/projects/ProjectWorkspacePage.tsx)):
  - Initiales `index.js` sank von **790,92 kB → 324,85 kB (95,99 kB gzip)**.
  - Separate Chunks für `react-vendor`, `yjs-vendor`, `lucide-icons`, `MapEditorWorkspace`, `DatabaseEditorView`, `MapEventsWorkspace`, `ResourceManagerView`, `PluginManagerView`.
  - **0 Chunk-Size-Warnungen!**
- **Deployment-Dateien im Repo-Root:**
  - [Dockerfile](file:///d:/Projects/mvweb/Dockerfile) (Multi-Stage: Bun → CGo-freies Go → Alpine + Git + Non-Root-User + `HEALTHCHECK`)
  - [docker-compose.yml](file:///d:/Projects/mvweb/docker-compose.yml) (inkl. optionalem `code-server`-Beispiel)
  - [README.md](file:///d:/Projects/mvweb/README.md)

---

## 7. Verifikation
- `bun test` → **12/12 PASS** (84 `expect()`-Checks, 43 ms)
- `bun run typecheck` → **0 Fehler**
- `bun run build` → **PASS** (0 Chunk-Warnungen)
- `go test ./...` → **PASS** (alle Pakete inkl. neuem `autocommit/flush`-RBAC-Test)
- `CGO_ENABLED=0 go build -o ..\mvweb.exe .\cmd\mvweb` → **PASS** (`mvweb.exe`, 20,35 MB)
- Live-Smoke-Test (`/api/v1/health`, SPA split chunks, `POST /git/autocommit/flush`) → **PASS**
- `projects/Project1` Git-Status: **CLEAN**
