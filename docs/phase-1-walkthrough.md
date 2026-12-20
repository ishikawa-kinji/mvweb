# Phase 1 Walkthrough — Backend-Fundament, Auth, Admin-UI & Projekt-Browser

Phase 1 von `mvweb` wurde gemäß [Spezifikation.md](../Spezifikation.md) und [architecture.md](architecture.md) umgesetzt und verifiziert.

---

## 1. Was umgesetzt wurde

### Architektur & Testumgebung
- **[architecture.md](architecture.md):** Vollständiger Architektur-Entwurf für Phasen 1–6 (Systemübersicht, Verzeichnislayout, SQLite-Datenmodell, `mvweb.json` Schema v1, MV-JSON-Normalisierungsregeln, API-/Playtest-Vertrag und RBAC-Sicherheitskonzept).
- **Testprojekt `projects/Project1`:** Als eigenes Git-Repository initialisiert (`.gitignore` für `save/`, initialer Commit `0b75fbf` mit 1.109 Dateien). Die Spieldaten blieben unverändert.

### Go-Backend (`src/`, CGo-frei)
- **Konfiguration (`internal/config`):** Lade-Priorität `CLI-Flags > Environment-Variablen > JSON-Config (-config) > Defaults`.
- **SQLite-Datenbank (`internal/db`):** Pure-Go `modernc.org/sqlite` im WAL-Modus mit eingebetteten, idempotenten SQL-Migrationen (`schema_migrations`, `users`, `sessions`, `project_permissions`, `app_settings`). Schutz gegen Löschen/Deaktivieren/Herabstufen des letzten aktiven Admins (`ErrLastAdmin`).
- **Auth & RBAC (`internal/auth`):**
  - Passwort-Hashing via **Argon2id** (`m=64 MiB, t=3, p=4, keyLen=32, saltLen=16`) im PHC-Format mit Constant-Time-Vergleich.
  - 32-Byte CSPRNG-Session-Tokens im HTTP-only Cookie (`mvweb_session`, `SameSite=Lax`), in SQLite nur als SHA-256-Hash gespeichert.
  - CSRF-Schutz (`X-Requested-With: mvweb`) auf allen mutierenden `/api/v1`-Endpunkten.
  - Effektive Projektrollen (`admin` / `editor` / `viewer`) inkl. `role_override` (kann einschränken, aber einen globalen `viewer` niemals hochstufen).
- **Deterministischer MV-JSON-Normalizer (`internal/mvjson`):**
  - Ordered-JSON-Parser (`OrderedObject` + `json.Number`), kein HTML-Escaping (erhält MV-Notetags wie `<Tag:1 & 2>`), kein abschließender Zeilenumbruch.
  - Unterstützt alle drei RPG-Maker-MV-Formate:
    - Datenbank-Arrays (`Actors.json`, `Classes.json`, `Tilesets.json`, `MapInfos.json`, …) inkl. Prüfung `arr[0] == null`.
    - Einzelobjekt (`System.json`).
    - 3-Block-Map-Dateien (`MapXXX.json`) inkl. Unterstützung für leere Event-Arrays (`"events":[]`, wie in `Map003.json`).
- **Projekt-Scanner, Dateisicherheit & `mvweb.json` (`internal/projects`):**
  - Erkennt MV-Projekte über `Game.rpgproject` + `data/System.json` (bewusst ohne „Create Project“-Route).
  - `SafeJoin` blockiert Path-Traversal (`..`, Backslashes, Null-Bytes, Laufwerksbuchstaben) sowie Symlinks außerhalb des Projekt-Roots.
  - Atomares Lesen/Schreiben von `mvweb.json` (Schema v1) und `data/*.json` (inkl. automatischer MV-Normalisierung).
- **Git-Integration (`internal/gitops`):**
  - Direkte `exec.CommandContext`-Aufrufe ohne Shell-Interpolation und mit festen Timeouts.
  - `Status` (`--porcelain=v1 -b -uall`, ohne führende Leerzeichen abzuschneiden), `Diff` (pro Datei inkl. Untracked-Vorschau oder gesamt), `Commit` (mit eingeloggtem User als Author/Committer), `Pull` & `Push` (nur Admin).
- **Auth-geschütztes Playtest-Hosting (`internal/playtest`):**
  - `/play/{projectId}` → `302` Redirect auf `/play/{projectId}/`.
  - `/play/{projectId}/*` hinter Auth + mindestens `viewer`-Berechtigung; blockiert Dotfiles (`.git`, `.gitignore`) sowie `mvweb.json`, `Game.rpgproject` und `package.json` mit `404`.
- **REST-API & CLI (`internal/api`, `cmd/mvweb`, `internal/webui`):**
  - Subcommands `serve` (Default, inkl. optionalem Einmal-Bootstrap über `MVWEB_BOOTSTRAP_ADMIN_USER`/`PASSWORD` und stündlichem Session-Cleanup) und `admin-init`.
  - Eingebettetes Frontend via `//go:embed all:dist`.

### Frontend-SPA (`src/web/`, Bun 1.5 + Vite + React 19 + TypeScript + Tailwind v4)
- **i18n (`src/i18n/`):** Vollständige typisierte Wörterbücher für **Deutsch (`de`)** und **Englisch (`en`)**, automatische Browser-Spracherkennung, `localStorage`-Persistenz, Sprachumschalter im Login und in der Topbar.
- **Login & AppShell:** Login-Formular, Navigation (`Projekte`, `Administration` für Admins), Passwort-ändern-Modal, Logout.
- **Projekt-Browser (`/`):** Übersicht aller freigegebenen Projekte mit Anzeigename, Projekt-ID, MV-Version, Locale, effektiver Rolle, Git-Status-Badge sowie *Öffnen* und *Playtest*.
- **Projekt-Workspace (`/projects/:projectId`):**
  - *Übersicht & Einstellungen (`mvweb.json`)* (Read-Only für `viewer`).
  - *Daten-Dateien (`/data/*.json`)* mit Dirty-State-Indikator, JSON-Syntax-Check und normalisiertem Save.
  - *Git-Panel* mit Branch, geänderten Dateien, farbigem Unified-Diff-Viewer, Commit-Formular (`editor`/`admin`) und `Pull`/`Push` (`admin`).
  - *Playtest* (eingebettetes iFrame + neuer Tab).
  - Deaktivierte Roadmap-Einträge für Phase 2–5.
- **Admin-Panel (`/admin`):** Benutzer anlegen, bearbeiten (Name/E-Mail/Rolle/Aktiv), Passwort zurücksetzen, löschen (Schutz des letzten Admins) und Projekt-Freigaben inkl. optionalem `viewer`-Override verwalten.

---

## 2. Verifikation & Testergebnisse

### Automatisierte Tests
| Prüfung | Befehl | Ergebnis |
|---|---|---|
| Go Unit- & Integrationstests | `cd src; go test -v ./...` | **PASS** — alle Pakete grün (`api`, `auth`, `config`, `db`, `gitops`, `mvjson`, `projects`) |
| MV-JSON Round-Trip (echte `Project1`-Dateien) | `TestRoundTripRealProject1Data` | **PASS (0-Byte-Diff)** für `Actors.json`, `Classes.json`, `CommonEvents.json`, `Items.json`, `Map001.json`, `Map003.json`, `Map004.json`, `MapInfos.json`, `System.json`, `Tilesets.json` (+ idempotente Normalisierung von `Map002.json`) |
| Frontend Typecheck | `cd src/web; bun run typecheck` | **PASS** (0 Fehler) |
| Frontend Production Build | `cd src/web; bun run build` | **PASS** (`src/internal/webui/dist/`, 1.29s) |
| CGo-freier Single-Binary-Build | `cd src; $env:CGO_ENABLED="0"; go build -o ..\mvweb.exe .\cmd\mvweb` | **PASS** (`mvweb.exe`, 19.1 MB) |

### End-to-End Smoke-Test (`mvweb.exe` + temporäre SQLite-DB)
- `GET /api/v1/health` → `200 {"status":"ok"}`
- `GET /` (eingebettete SPA) → `200` mit `<div id="root">`
- `GET /play/Project1/` (unauthentifiziert) → `401`
- `POST /api/v1/auth/login` (mit `X-Requested-With: mvweb`) → `200` + Session-Cookie
- `GET /api/v1/projects` → `200` enthält `Project1`
- `GET /api/v1/projects/Project1/git/status` → `200 {"isGitRepo":true,"branch":"main","ahead":0,"behind":0,"clean":true,"files":[]}`
- `GET /play/Project1` → `302` Redirect auf `/play/Project1/`
- `GET /play/Project1/` (authentifiziert) → `200` enthält `rpg_core.js`
- `GET /play/Project1/.git/HEAD` → `404`
- `GET /play/Project1/package.json` → `404`
- `projects/Project1` Git-Status danach: **sauber**.

---

## 3. Schnellstart (Nutzung & Entwicklung)

### Produktiv / Single Binary
```powershell
# 1. Einmalig initialen Admin anlegen
.\mvweb.exe admin-init --db .\mvweb.db --username admin --password "DeinSicheresPasswort" --display-name "Admin" --email "admin@example.local"

# 2. Server starten
.\mvweb.exe serve --addr ":8080" --projects-dir ".\projects" --db ".\mvweb.db"
```
Danach im Browser unter `http://localhost:8080` anmelden.

### Frontend-Entwicklung (mit Live-Reload)
```powershell
# Terminal 1: Go-Backend
cd src
go run ./cmd/mvweb serve --addr ":8080" --projects-dir "../projects" --db "./dev.db"

# Terminal 2: Vite Dev-Server (proxyt /api und /play nach :8080)
cd src/web
bun run dev
```

### Produktions-Rebuild nach Änderungen
```powershell
cd src/web
bun run typecheck
bun run build
cd ..
$env:CGO_ENABLED="0"
go build -o ..\mvweb.exe .\cmd\mvweb
```

---

## 4. Bekannte Details / Funde aus `Project1`
- `data/Map002.json` in `Project1` ist extern 4-Space-pretty-printed gespeichert (alle anderen Maps wie `Map001`, `Map003`, `Map004` nutzen das kompakte 3-Block-MV-Format). Beim ersten Speichern über `mvweb` wird sie automatisch und idempotent ins originale MV-Format normalisiert.
- Leere Maps (wie `Map003.json`) speichern `"events":[]` ohne `null` an Index `0` — dies wird vom Normalizer korrekt unterstützt und erhalten.
