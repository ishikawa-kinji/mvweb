# Phase 6 Walkthrough — Echtzeit-Kollaboration, Auto-Commit & File-Watcher

Phase 6 schließt alle sechs Phasen der `Spezifikation.md` ab: **WebSocket-Presence & Soft-Locking**, **Yjs-CRDT-Echtzeit-Kollaboration** (inkl. Live-Cursor im Map-Editor), **Debounced Auto-Commit**, **Git-Historie & nicht-destruktiver Admin-Rollback** sowie ein **`fsnotify`-File-Watcher** für externe Änderungen.

---

## 1. Neue Abhängigkeiten (CGo-frei)

- **Go (`src/go.mod`):**
  - `github.com/gorilla/websocket v1.5.3` — WebSocket-Transport für Presence, Cursor & Yjs-Relay
  - `github.com/fsnotify/fsnotify v1.10.1` — plattformunabhängiger File-Watcher
- **Frontend (`src/web/package.json`):**
  - `yjs@13.6.33` — CRDT-Engine für konfliktfreies Live-Merging direkt im Browser (kein externer SaaS-Dienst)

---

## 2. Backend: WebSocket-Hub, Auto-Commit, File-Watcher & Git-Historie

### Dateien
- [hub.go](file:///d:/Projects/mvweb/src/internal/collab/hub.go): Authentifizierter projektbezogener WebSocket-Hub (`/api/v1/projects/{projectId}/ws`):
  - **Presence & Soft-Locking:** Verwaltet Online-Benutzer, aktive Tabs/Dateien, `editing`-Status und deterministische Benutzerfarben (`welcome` / `presence`-Broadcasts).
  - **Live-Cursor:** Leichtgewichtiger `cursor`-Broadcast pro Projekt ohne kompletten Presence-Rebuild.
  - **Yjs-CRDT-Relay:** Raumverwaltung pro Dokument (`data/MapXXX.json`, `data/Actors.json`, …) mit `yjs_join`, `yjs_sync` (`isSeeder` für den ersten Client oder Replay bis zu 500 Updates) und `yjs_update`. **Strikte RBAC-Prüfung auf dem Server:** Benutzer mit Rolle `viewer` werden bei `yjs_update` serverseitig blockiert.
  - **Lifecycle-Hooks:** Benachrichtigt `AutoCommitter.FlushNow`, sobald der letzte Client ein Projekt verlässt; `NotifyFileSaved`, `NotifyExternalChange` und `NotifyAutoCommit`.
  - **Sicherheit:** Same-Origin-Check (`CheckOrigin`), 4-MiB-Read-Limit, 2-MiB-Yjs-Update-Limit, Ping/Pong-Keepalive.
- [autocommit.go](file:///d:/Projects/mvweb/src/internal/collab/autocommit.go): Debounced Auto-Commit-Scheduler basierend auf `mvweb.json` (`git.autoCommit`, `git.autoCommitIntervalMinutes`). Manueller Commit/Rollback bricht laufende Timer ab; Trennen des letzten WebSocket-Clients löst `FlushNow` aus.
- [watcher.go](file:///d:/Projects/mvweb/src/internal/watcher/watcher.go): `fsnotify`-Watcher für `mvweb.json`, `data/*.json`, `js/plugins.js`, `js/plugins/*.js`, `img/*/*.png`, `audio/*/*.{ogg,m4a}`. Ignoriert `.git/`, `save/` und `.mvweb-tmp-*`, bündelt Bursts (350 ms Debounce) und unterdrückt eigene Schreibvorgänge von `mvweb` (`MarkSelfWrite` / `MarkProjectSelfWrite`).
- [history.go](file:///d:/Projects/mvweb/src/internal/gitops/history.go):
  - `Log(ctx, dir, limit, relPath)` — Commit-Historie inkl. Dateiliste.
  - `ShowCommit(ctx, dir, hash)` — Commit-Details + Diff (256-KiB-Limit).
  - `RollbackFile(ctx, dir, hash, relPath, authorName, authorEmail)` — nicht-destruktiver Datei-Rollback (stellt geänderte Dateien wieder her oder entfernt neu hinzugefügte Dateien sauber über `git rm -f` + direktem Commit).
  - `RollbackProject(ctx, dir, hash, authorName, authorEmail)` — nicht-destruktiver Projekt-Rollback über `git read-tree --reset -u <hash>` + neuen Commit auf `HEAD` (volle lineare Historie bleibt erhalten).
- [collab_handlers.go](file:///d:/Projects/mvweb/src/internal/api/collab_handlers.go), [server.go](file:///d:/Projects/mvweb/src/internal/api/server.go), [main.go](file:///d:/Projects/mvweb/src/cmd/mvweb/main.go): Registrierung aller Endpunkte, Start des Watchers im Hintergrund, sauberes Herunterfahren via `srv.Close()` und Hooks für `markSelfWrite` / `onProjectMutation` in [project_handlers.go](file:///d:/Projects/mvweb/src/internal/api/project_handlers.go), [asset_handlers.go](file:///d:/Projects/mvweb/src/internal/api/asset_handlers.go) und [plugin_handlers.go](file:///d:/Projects/mvweb/src/internal/api/plugin_handlers.go).

### Neue REST- & WebSocket-Endpunkte (`/api/v1/projects/{projectId}/...`)
| Methode | Route | Rolle | Beschreibung |
| :--- | :--- | :--- | :--- |
| `GET` (WS) | `/ws` | `viewer`+ | Echtzeit-WebSocket (Presence, Cursor, Yjs-Sync, External-Change, Auto-Commit) |
| `GET` | `/git/history?limit=30&file=...` | `viewer`+ | Commit-Historie |
| `GET` | `/git/commits/{hash}` | `viewer`+ | Commit-Metadaten & Diff |
| `GET` | `/git/autocommit` | `viewer`+ | Status & vorgemerkte Dateien des Auto-Committers |
| `POST` | `/git/rollback/file` | `admin` | Einzelne Datei auf Commit zurücksetzen (neuer Commit) |
| `POST` | `/git/rollback/project` | `admin` | Gesamtes Projekt auf Commit zurücksetzen (neuer Commit) |

---

## 3. Frontend: Kollaboration, Yjs CRDT, Live-Cursor & Git-History-UI

### Dateien
- [yjsSync.ts](file:///d:/Projects/mvweb/src/web/src/features/collab/yjsSync.ts): Deterministische CRDT-Adapter für:
  - **Maps (`data/MapXXX.json`):** `Y.Map('meta')`, `Y.Map('tiles')` (pro Index, minimale Diffs), `Y.Map('events')` (pro Event-ID).
  - **Datenbank-Arrays (`Actors.json` … `CommonEvents.json`):** `Y.Map('entries')` (1-basiert nach ID) + `length`.
  - **System-Objekt (`System.json`):** `Y.Map('fields')` pro Top-Level-Feld.
- [CollabContext.tsx](file:///d:/Projects/mvweb/src/web/src/features/collab/CollabContext.tsx): Auto-Reconnect-WebSocket-Client, Presence-Tracking, gedrosselte Cursor-Sendungen (~45 ms), `externalChanges`/`reloadEpoch` und Yjs-Raum-Multiplexing (chunk-sicheres Base64).
- [useYjsDoc.ts](file:///d:/Projects/mvweb/src/web/src/features/collab/useYjsDoc.ts): React-Hook für Yjs-Räume (verhindert Echo-Schleifen über Origin `'remote'`).
- [CollabWidgets.tsx](file:///d:/Projects/mvweb/src/web/src/features/collab/CollabWidgets.tsx): `PresenceBar` (Live/Offline-Status + farbige Avatar-Pills), `SoftLockBanner` (Yjs-Hinweis oder Soft-Lock-Warnung bei Raw-JSON), `ExternalChangeBanner` (Reload-Banner bei externen Änderungen).
- [GitHistoryPanel.tsx](file:///d:/Projects/mvweb/src/web/src/features/collab/GitHistoryPanel.tsx): Auto-Commit-Statuskarte, Commit-Historie, Diff-Ansicht sowie Admin-Rollback pro Datei und für das gesamte Projekt.
- **Editor-Integrationen:**
  - [tileRenderer.ts](file:///d:/Projects/mvweb/src/web/src/features/mapeditor/tileRenderer.ts) & [MapCanvas.tsx](file:///d:/Projects/mvweb/src/web/src/features/mapeditor/components/MapCanvas.tsx): Rendert farbige **Live-Cursor-Rahmen inkl. Namens-Pill** auf der Map.
  - [MapEditorWorkspace.tsx](file:///d:/Projects/mvweb/src/web/src/features/mapeditor/MapEditorWorkspace.tsx): Yjs-Sync für Tiles & Events, Live-Cursor-Broadcast, `SoftLockBanner`, External-Reload.
  - [MapEventsWorkspace.tsx](file:///d:/Projects/mvweb/src/web/src/features/events/MapEventsWorkspace.tsx): Teilt sich denselben `data/MapXXX.json`-Yjs-Raum wie der Map-Editor.
  - [DatabaseContext.tsx](file:///d:/Projects/mvweb/src/web/src/features/database/DatabaseContext.tsx) & [DatabaseEditorView.tsx](file:///d:/Projects/mvweb/src/web/src/features/database/editors/DatabaseEditorView.tsx): Live-Yjs-Sync pro aktiver Datenbank-Datei, Presence & `SoftLockBanner`.
  - [ProjectWorkspacePage.tsx](file:///d:/Projects/mvweb/src/web/src/features/projects/ProjectWorkspacePage.tsx): `CollabProvider`, `PresenceBar`, `ExternalChangeBanner`, `TabPresenceSync`, Soft-Lock in `DataFilesTab` und `GitHistoryPanel` im Git-Tab.
- [de.ts](file:///d:/Projects/mvweb/src/web/src/i18n/de.ts) & [en.ts](file:///d:/Projects/mvweb/src/web/src/i18n/en.ts): Vollständige DE/EN-Übersetzungen für `collab.*` und `workspace.git.*`.

---

## 4. Verifikation

- **Go-Tests (`go test ./...`):** Alle Pakete bestanden:
  - `internal/gitops` (inkl. [history_test.go](file:///d:/Projects/mvweb/src/internal/gitops/history_test.go))
  - `internal/collab` (inkl. [hub_test.go](file:///d:/Projects/mvweb/src/internal/collab/hub_test.go) — Presence, Yjs-Sync, Viewer-RBAC-Sperre, Debounced Auto-Commit)
  - `internal/watcher` (inkl. [watcher_test.go](file:///d:/Projects/mvweb/src/internal/watcher/watcher_test.go) — Self-Write-Unterdrückung & externe Änderung)
  - `internal/api` (inkl. [api_test.go](file:///d:/Projects/mvweb/src/internal/api/api_test.go) — History, Auto-Commit-Status, Rollback-RBAC & authentifiziertes WebSocket-Upgrade)
- **Frontend-Tests & Build (`bun test; bun run typecheck; bun run build`):**
  - 11/11 Bun-Tests bestanden (39 `expect()`-Checks, inkl. [yjsSync.test.ts](file:///d:/Projects/mvweb/src/web/src/features/collab/yjsSync.test.ts)).
  - `tsc --noEmit`: 0 Fehler.
  - Vite-Build nach `src/internal/webui/dist/` erfolgreich (790,92 kB / 208,71 kB gzip).
- **CGo-freier Binary-Build:** `CGO_ENABLED=0 go build -o ..\mvweb.exe .\cmd\mvweb` erfolgreich (`mvweb.exe`, 20,31 MB).
- **Live-Smoke-Test gegen `projects/Project1` (temporäre SQLite-DB):**
  - `GET /git/history?limit=5`: Commit `0b75fbf` (`Initial RPG Maker MV project commit`) gefunden.
  - `GET /git/autocommit`: `{"enabled":false,"intervalMinutes":5,"pending":false,"pendingFiles":[]}`.
  - `WS /api/v1/projects/Project1/ws` (mit Session-Cookie über `ClientWebSocket`): `welcome`-Nachricht erfolgreich empfangen.
  - `git -C d:\Projects\mvweb\projects\Project1 status --porcelain`: **sauber (CLEAN)**.
