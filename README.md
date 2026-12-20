# mvweb v1.0.0 — Self-Hosted RPG Maker MV Web-Editor

Plattformunabhängiger, selbstgehosteter Web-Editor für bestehende **RPG Maker MV**-Projekte. Ausgeliefert als einzelne, CGo-freie **Go-Binary** mit eingebetteter **React/TypeScript-SPA**, SQLite-Benutzerverwaltung, **Yjs-Echtzeit-Kollaboration** und voller Kompatibilität zum originalen Windows-Editor.

> **Hinweis zum Lizenzschutz:** `mvweb` bietet bewusst **keine** Funktion zum Anlegen neuer Projekte. Neue Projekte müssen weiterhin mit der lizenzierten Original-Software erstellt und per Git in das konfigurierte `PROJECTS_DIR` gelegt werden.

---

## Features

- **Auth, RBAC & Admin-UI:** Argon2id-Passwort-Hashing, HTTP-only Session-Cookies, CSRF-Schutz (`X-Requested-With: mvweb`), Rollen (`admin`, `editor`, `viewer`) inkl. projektspezifischer Freigaben.
- **Database-Editor (alle 13 Kategorien):** `Actors`, `Classes`, `Skills`, `Items`, `Weapons`, `Armors`, `Enemies`, `Troops` (mit Battle-Stage DnD), `States`, `Animations`, `Tilesets`, `CommonEvents`, `System` inkl. `traits`/`effects`-Tabellen, Notetag-Editor, Raw-JSON-Inspektor und globaler visueller Asset-Picker.
- **Visueller Block-Event-Editor (100 % Abdeckung):** Verschachtelte Drag-&-Drop-Blöcke (Scratch/GDevelop-Stil), verlustfreie `indent`-Konvertierung, **alle 103 RPG-Maker-MV-Befehle (103/103)** inkl. `301`/`601`–`604` (Kampf-Zweige), `302`/`605` (Shop-Artikelliste) und `105`/`405` (Lauftext), Copy/Paste über Events hinweg und Undo/Redo.
- **Map-Editor (exakte visuelle Parität):** 4-Pass-Canvas-2D-Renderer inkl. originaler MV-1.6.3-Autotile-Tabellen, Schatten & Regionen, Größenveränderbare/einklappbare Panels, `Ctrl+Scroll`-Zoom, Panning (`Leertaste+Ziehen` / mittlere Maustaste), Tastenkürzel (`B`, `R`, `O`, `F`, `E`, `I`, `H`, `G`, `1`–`3`, `Ctrl+S`), Kontextmenü mit vorbereitetem Editor-Plugin-Hook.
- **Ressourcen- & Plugin-Manager:** Drag-&-Drop-Upload mit Magic-Byte-Validierung (`PNG`, `OGG`, `M4A`, `.js`), Bildvorschau, Audio-Player (inkl. Warnung bei fehlendem `.ogg`/`.m4a`-Gegenstück), **Referenzprüfung vor dem Löschen** sowie Verwaltung von `js/plugins.js` mit optionalem Web-VSCode (`code-server`)-Link.
- **Echtzeit-Kollaboration, Git, Auto-Commit & File-Watcher:** WebSocket-Presence & Soft-Locking, **Yjs CRDT** Live-Merging für Maps, Events & Datenbank (inkl. Live-Cursor im Map-Editor), debounced **Auto-Commit** gemäß `mvweb.json`, Commit-Historie & nicht-destruktiver Admin-Rollback sowie `fsnotify`-Watcher für externe Änderungen.
- **Playtest-Hosting:** Auth-geschütztes `/play/{projectId}/` (im iFrame oder neuen Tab); `.git`, `mvweb.json`, `Game.rpgproject` und `package.json` sind gesperrt.
- **Vollbreite & Ergonomie:** 100 % horizontale Flächennutzung, einklappbare Sidebar, Auto-Fill-Grids, `Ctrl+S`, `beforeunload`-Warnung, Tab-Persistenz in der URL (`?tab=...`), DE/EN i18n.

---

## Schnellstart (Single Binary)

```powershell
# Initialen Admin-Account anlegen
.\mvweb.exe admin-init --db .\mvweb.db --username admin --password "sicheres-passwort" --display-name "Admin" --email "admin@local"

# Server starten
.\mvweb.exe serve -addr 127.0.0.1:8080 -db .\mvweb.db -projects-dir .\projects
```

Danach im Browser unter `http://127.0.0.1:8080` anmelden.

---

## Docker Compose (Self-Hosting)

```bash
docker compose up --build -d
```

Wichtige Umgebungsvariablen (siehe [docker-compose.yml](docker-compose.yml)):
- `MVWEB_ADDR` (Standard `:8080`)
- `MVWEB_DB_PATH` (Standard `/data/mvweb.db`)
- `MVWEB_PROJECTS_DIR` (Standard `/projects`)
- `MVWEB_COOKIE_SECURE` (`true` hinter HTTPS-Reverse-Proxy)
- `MVWEB_BOOTSTRAP_ADMIN_USER` / `MVWEB_BOOTSTRAP_ADMIN_PASSWORD`
- `MVWEB_CODE_SERVER_URL_TEMPLATE` (optional, Platzhalter `{{projectId}}`, `{{filename}}`)

---

## Releases & Container (GitHub Actions)

Beim Pushen eines Versions-Tags (z. B. `git tag v1.0.1 && git push origin v1.0.1`) baut der Release-Workflow ([.github/workflows/release.yml](.github/workflows/release.yml)) auf einem einzelnen `ubuntu-latest`-Runner:

- **Binaries & Prüfsummen** als GitHub-Release-Assets: `mvweb-linux-amd64`, `mvweb-windows-amd64.exe` und `checksums.txt` (SHA-256).
- **Docker-Image** in der GitHub Container Registry: `ghcr.io/<owner>/<repo>:<version>` (sowie `:major.minor`, `:major` und `:latest`), erstellt aus der bereits kompilierten Binary über [.github/Dockerfile.release](.github/Dockerfile.release).

Der CI-Workflow ([.github/workflows/ci.yml](.github/workflows/ci.yml)) prüft Pushs und Pull Requests auf `main` mit Bun-/Go-Caching, `cancel-in-progress` und `paths-ignore` für reine Dokumentationsänderungen.

---

## Lokale Entwicklung & Build

Voraussetzungen: **Go** (1.27+), **Bun** (1.x), **Git**.

```powershell
# 1. Frontend-Tests, Typecheck & Build nach src/internal/webui/dist/
Set-Location src/web
bun install
bun test
bun run typecheck
bun run build

# 2. Backend-Tests & CGo-freies Binary bauen
Set-Location ..
go test ./...
$env:CGO_ENABLED="0"
go build -o ..\mvweb.exe .\cmd\mvweb
```

---

## Dokumentation

- [Spezifikation](Spezifikation.md)
- [Architektur-Übersicht](docs/architecture.md)
- Phase-Walkthroughs: [Phase 1](docs/phase-1-walkthrough.md) · [Phase 2](docs/phase-2-walkthrough.md) · [Phase 3](docs/phase-3-walkthrough.md) · [Phase 4](docs/phase-4-walkthrough.md) · [Phase 5](docs/phase-5-walkthrough.md) · [Phase 6](docs/phase-6-walkthrough.md) · [Phase 7](docs/phase-7-walkthrough.md)
