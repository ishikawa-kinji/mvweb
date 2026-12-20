# mvweb — Gesamtarchitektur (Phasen 1–6)

Dieses Dokument beschreibt die übergreifende Architektur für den selbst gehosteten **RPG Maker MV Web-Editor** (`mvweb`) gemäß [Spezifikation.md](../Spezifikation.md).

---

## 1. Grundprinzipien

1. **Plattformunabhängigkeit:** Läuft in jedem modernen Browser ohne lokale File System Access API.
2. **Lizenz- & Projektschutz:** Das Backend bietet bewusst **keine** Funktion zum Anlegen neuer Projekte. Projekte werden mit der lizenzierten RPG-Maker-MV-Software erstellt und per Git in `PROJECTS_DIR` bereitgestellt.
3. **100 % MV-Kompatibilität:** Spiel-Daten (`/data/`, `/img/`, `/audio/`, `/js/`) bleiben für den originalen Windows-Editor nutzbar. Ein deterministischer JSON-Normalizer reproduziert die originalen MV-Formate für saubere Git-Diffs.
4. **CGo-freies Single-Binary-Deployment:** Go-Backend (`net/http` + `chi`, `modernc.org/sqlite`, `golang.org/x/crypto/argon2`) mit eingebettetem Frontend (`embed.FS`).

---

## 2. Systemübersicht

```mermaid
flowchart LR
    Browser["Browser (TypeScript SPA<br/>React 19 + Vite + i18n DE/EN)"]

    subgraph GoServer["mvweb Go-Server (Single Binary, CGO_ENABLED=0)"]
        Router["chi Router & Auth/RBAC Middleware"]
        SPA["embed.FS Static UI"]
        API["REST API (/api/v1/*)"]
        Play["Playtest Handler (/play/:projectId/*)"]
        WS["WebSocket Hub (Phase 6: Presence / Yjs)"]
        Watcher["File Watcher (Phase 6: fsnotify)"]
        Services["Domain Services:<br/>Auth · Projects · MVJSON · GitOps"]
    end

    SQLite[("SQLite (modernc.org/sqlite)<br/>Users · Sessions · Permissions")]
    ProjectsDir[("PROJECTS_DIR/<br/>Project1/ (MV + mvweb.json + .git)")]

    Browser -- "HTTP / Cookies" --> Router
    Browser -. "WS (Phase 6)" .-> WS
    Router --> SPA
    Router --> API
    Router --> Play
    API --> Services
    Play --> Services
    WS -.-> Services
    Watcher -.-> ProjectsDir
    Services --> SQLite
    Services --> ProjectsDir
```

---

## 3. Verzeichnisstruktur

```text
d:\Projects\mvweb\
├── Spezifikation.md
├── docs/
│   ├── architecture.md               # Gesamtdokumentation (Phasen 1–6)
│   └── phase-1-walkthrough.md        # Walkthrough Phase 1 (analog Phase 2–6)
├── projects/
│   └── Project1/                     # Testprojekt (MV 1.6.3, eigenes Git-Repo)
└── src/
    ├── go.mod
    ├── go.sum
    ├── cmd/mvweb/main.go             # CLI: `serve` (Default) & `admin-init`
    ├── internal/
    │   ├── config/                   # JSON-Config + ENV + CLI-Flags
    │   ├── db/                       # SQLite (WAL), embedded SQL-Migrationen, Repositories
    │   ├── auth/                     # Argon2id, Sessions, Cookies, RBAC, CSRF
    │   ├── projects/                 # MV-Scanner, SafeJoin-Guard, mvweb.json Store
    │   ├── mvjson/                   # Deterministischer MV-JSON-Normalizer (3 MV-Formate)
    │   ├── gitops/                   # os/exec Git-Wrapper (ohne Shell)
    │   ├── playtest/                 # Auth-geschütztes Playtest-Hosting (/play/:projectId/)
    │   ├── api/                      # chi-Router, REST-Handler, Error-Contract, SPA-Fallback
    │   └── webui/                    # //go:embed all:dist
    └── web/                          # Bun + Vite + React 19 + TypeScript + Tailwind v4
        ├── package.json
        ├── vite.config.ts            # Build -> ../internal/webui/dist, Proxy -> :8080
        └── src/
            ├── i18n/                 # Typisiertes DE/EN Wörterbuch + Provider + Switcher
            ├── api/                  # Typisierter Fetch-Client
            ├── auth/                 # AuthContext, Login, Role-Guards
            ├── layouts/              # AppShell (Topbar, Navigation, Sprachwahl)
            ├── components/           # Modal, Badge, etc.
            └── features/
                ├── projects/         # Browser, Workspace (Settings, JSON, Git, Playtest)
                ├── admin/            # Benutzer-, Rollen- & Projekt-Freigaben-UI
                ├── database/         # [Phase 2]
                ├── events/           # [Phase 3]
                ├── mapeditor/        # [Phase 4]
                ├── assets/           # [Phase 5]
                └── plugins/          # [Phase 5]
```

> **Hinweis zu `embed.FS`:** Go erlaubt in `//go:embed` keine `..`-Pfade. Daher liegt `go.mod` direkt in `src/`, und Vite schreibt das Produktions-Build nach `src/internal/webui/dist/`.

---

## 4. Datenmodell

### 4.1 SQLite-Datenbank (`mvweb.db`)

Alle Migrationen liegen eingebettet unter `src/internal/db/migrations/` und laufen idempotent beim Server-Start (`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;`).

| Tabelle | Zweck | Wichtige Spalten |
|---|---|---|
| `schema_migrations` | Angewendete DB-Migrationen | `version` (PK), `applied_at` |
| `users` | Benutzerkonten & globale Rollen | `id` (PK), `username` (UNIQUE), `display_name`, `email`, `password_hash`, `role` (`admin`/`editor`/`viewer`), `is_active`, `created_at`, `updated_at` |
| `sessions` | Persistente HTTP-only Sessions | `id` (PK), `token_hash` (UNIQUE, SHA-256), `user_id` (FK), `expires_at`, `created_at`, `last_seen_at` |
| `project_permissions` | Projekt-Freigaben pro User | `user_id` (FK), `project_id`, `role_override` (`NULL`/`editor`/`viewer`), `created_at` — PK `(user_id, project_id)` |
| `app_settings` | Instanzweite Einstellungen (z. B. generiertes `session_secret`) | `key` (PK), `value` |

### 4.2 Projekt-Metadaten (`mvweb.json`, Schema v1)

Liegt optional im Wurzelverzeichnis jedes Projekts (`<PROJECTS_DIR>/<projectId>/mvweb.json`) und wird beim Playtest-Ausliefern blockiert.

```json
{
  "schemaVersion": 1,
  "displayName": "Mein Aventurien-Projekt",
  "description": "Optionale Projektbeschreibung",
  "git": {
    "autoCommit": false,
    "autoCommitIntervalMinutes": 5
  },
  "externalEditors": {
    "pluginCodeUrlTemplate": "https://code.example.local/?folder=/projects/{{projectId}}&file=js/plugins/{{filename}}"
  },
  "editorPlugins": [],
  "banner": ""
}
```

---

## 5. MV-JSON-Normalisierung (`internal/mvjson`)

RPG Maker MV nutzt drei spezifische JSON-Formate **ohne** HTML-Escaping (`<`, `>`, `&` bleiben für Notetags erhalten) und **ohne** abschließenden Zeilenumbruch. Der Normalizer nutzt eine eigene Ordered-JSON-Repräsentation (`OrderedObject` + `json.Number`), sodass unveränderte Schlüsselreihenfolgen und Zahlen **byte-identisch** bleiben.

1. **Datenbank-Arrays** (`Actors.json`, `Classes.json`, `Skills.json`, `Items.json`, `Weapons.json`, `Armors.json`, `Enemies.json`, `Troops.json`, `States.json`, `Animations.json`, `Tilesets.json`, `CommonEvents.json`, `MapInfos.json`):
   - Validierung: Root ist Array, Index `0` ist `null`.
   - Ausgabe: `[\nnull,\n{...},\n{...}\n]` (pro Eintrag eine kompakte Zeile).
2. **Einzelobjekt** (`System.json`):
   - Validierung: Root ist Objekt.
   - Ausgabe: eine einzelne kompakte JSON-Zeile.
3. **Map-Dateien** (`Map[0-9]{3}.json`):
   - Validierung: Root ist Objekt, `data` ist Array, `events` ist Array mit Index `0 == null`.
   - Ausgabe:
     ```json
     {
     <alle Header-Keys kompakt in einer Zeile>,
     "data":[...],
     "events":[
     null,
     {...}
     ]
     }
     ```

---

## 6. API- & Playtest-Vertrag

### 6.1 Fehlerformat

Alle API-Fehler liefern ein einheitliches JSON-Format:

```json
{
  "error": {
    "code": "forbidden",
    "message": "Insufficient permissions"
  }
}
```

### 6.2 Phase 1 REST-Endpunkte (`/api/v1`)

| Methode & Pfad | Zugriff | Beschreibung |
|---|---|---|
| `GET /health` | öffentlich | Health-Check (`{"status":"ok"}`) |
| `POST /auth/login` | öffentlich + CSRF | Login, setzt HTTP-only Session-Cookie |
| `POST /auth/logout` | Auth + CSRF | Session widerrufen & Cookie löschen |
| `GET /auth/me` | Auth | Aktueller Benutzer |
| `POST /auth/password` | Auth + CSRF | Eigenes Passwort ändern |
| `GET /projects` | Auth | Liste aller freigegebenen Projekte (Admins sehen alle) |
| `GET /projects/{projectId}` | `viewer`+ | Projekt-Details, `mvweb.json`, effektive Rolle, Git-Kurzstatus |
| `PUT /projects/{projectId}/meta` | `editor`+ & CSRF | Speichert `mvweb.json` atomar |
| `GET /projects/{projectId}/data` | `viewer`+ | Liste aller `data/*.json`-Dateien |
| `GET /projects/{projectId}/data/{filename}` | `viewer`+ | Rohinhalt einer `data/*.json`-Datei |
| `PUT /projects/{projectId}/data/{filename}` | `editor`+ & CSRF | Normalisiert (MV-Format) & speichert atomar |
| `GET /projects/{projectId}/git/status` | `viewer`+ | Branch, Ahead/Behind, geänderte Dateien |
| `GET /projects/{projectId}/git/diff` | `viewer`+ | Unified Diff (optional `?file=...`) |
| `POST /projects/{projectId}/git/commit` | `editor`+ & CSRF | Manuelles Commit mit eingeloggtem User als Author |
| `POST /projects/{projectId}/git/pull` | `admin` & CSRF | `git pull` |
| `POST /projects/{projectId}/git/push` | `admin` & CSRF | `git push` |
| `GET /admin/users` | `admin` | Alle Benutzer inkl. Projekt-Anzahl |
| `POST /admin/users` | `admin` & CSRF | Benutzer anlegen |
| `PATCH /admin/users/{id}` | `admin` & CSRF | Name, E-Mail, Rolle, Aktiv-Status ändern |
| `POST /admin/users/{id}/password` | `admin` & CSRF | Passwort zurücksetzen |
| `DELETE /admin/users/{id}` | `admin` & CSRF | Benutzer löschen (letzter Admin geschützt) |
| `GET /admin/users/{id}/permissions` | `admin` | Projekt-Freigaben lesen |
| `PUT /admin/users/{id}/permissions` | `admin` & CSRF | Projekt-Freigaben ersetzen |

### 6.3 Playtest-Hosting

- `GET /play/{projectId}` → `302 Found` auf `/play/{projectId}/` (damit relative Pfade in `index.html` wie `js/libs/pixi.js` korrekt aufgelöst werden).
- `GET /play/{projectId}/*` → erfordert Auth + mindestens `viewer`-Zugriff auf das Projekt.
- Blockliste (liefert `404`): alle Pfadsegmente beginnend mit `.` (u. a. `.git`, `.gitignore`) sowie `mvweb.json`, `Game.rpgproject`, `package.json`.
- Header: `Cache-Control: no-cache`.

### 6.4 Geplante Erweiterungen (Phasen 2–6)

| Phase | Backend-Erweiterungen | Frontend-Erweiterungen |
|---|---|---|
| **Phase 2** | Asset-Listing & -Serving (`/api/v1/projects/{id}/assets/{category}`), nutzt bestehendes `data/*.json`-API | Database-Editor (Stufen A–C), Traits/Effects-Tabellen, Notetag-Editor, globale visuelle Grafik-Picker, Dirty-State & Pre-Commit-Diff |
| **Phase 3** | Nutzt `data/MapXXX.json` & `data/CommonEvents.json` | Visueller Block-Event-Editor (Flatten/Unflatten MV-`indent`), 20–30 Hauptbefehle + verlustfreie Fallback-Blöcke, Event-Pages |
| **Phase 4** | Map-CRUD/Resize, `MapInfos.json`-Baum-Updates | PixiJS-Map-Renderer (MV-Parität), Resizable Split-Panes, Zeichenwerkzeuge, Undo/Redo, Kontextmenü inkl. vorbereitetem Editor-Plugin-Hook |
| **Phase 5** | Asset-Upload (PNG/OGG/M4A Validierung), Asset-Delete mit JSON-Referenz-Check, `js/plugins.js`-Parser/Writer & Plugin-Upload | Ressourcen-Manager (DnD, Bild/Audio-Preview), Plugin-Manager + `code-server`-Link |
| **Phase 6** | WebSocket-Hub (`/api/v1/projects/{id}/ws`), Presence/Soft-Locks, Yjs-CRDT-Relay, Debounced Auto-Commit, Admin-History/Rollback, `fsnotify`-Watcher | Presence-Avatare, Soft-Lock-Warnungen, Live-CRDT, Commit-History/Rollback-UI, Reload-Prompt bei externen Änderungen |

---

## 7. Sicherheits- & RBAC-Konzept

| Fähigkeit | `viewer` | `editor` | `admin` |
|---|:---:|:---:|:---:|
| Projekte auflisten, `mvweb.json` & `data/*.json` lesen, Playtest | ✅ (freigegeben) | ✅ (freigegeben) | ✅ (alle) |
| `data/*.json` & `mvweb.json` speichern, Git Commit | ❌ | ✅ (freigegeben, ohne `viewer`-Override) | ✅ |
| Git Status / Diff lesen | ✅ (freigegeben) | ✅ (freigegeben) | ✅ |
| Git Pull / Git Push / (Phase 6: Rollback) | ❌ | ❌ | ✅ |
| Benutzer, Rollen & Projekt-Freigaben verwalten | ❌ | ❌ | ✅ |

- **Passwort-Hashing:** `argon2id` (`m=64 MiB, t=3, p=4, keyLen=32, saltLen=16`) im PHC-Format; Vergleich mit `subtle.ConstantTimeCompare`.
- **Sessions:** 32-Byte CSPRNG-Token im HTTP-only Cookie (`SameSite=Lax`, `Path=/`, `Secure` konfigurierbar). In SQLite liegt ausschließlich der **SHA-256-Hash** des Tokens.
- **CSRF-Schutz:** Alle `POST`/`PUT`/`PATCH`/`DELETE`-Requests unter `/api/v1` verlangen den Custom-Header `X-Requested-With: mvweb`.
- **Projekt-Override-Regel:** Ein `role_override` in `project_permissions` kann Rechte einschränken (`editor` → `viewer` auf einem Projekt), aber einen globalen `viewer` niemals zu einem `editor` hochstufen.
- **Schutz des letzten Admins:** Der letzte aktive Administrator kann weder gelöscht, deaktiviert noch herabgestuft werden.
- **Path-Traversal-Schutz (`SafeJoin`):** Strikte `projectId`-Validierung (`^[A-Za-z0-9._-]+$`), Blockierung von `..`, Null-Bytes, Laufwerksbuchstaben und aufgelösten Symlinks außerhalb des erlaubten Wurzelverzeichnisses.
- **Git-Aufrufe:** Direkter Aufruf via `exec.CommandContext` mit Argument-Slice (keine Shell-Interpolation) und festen Timeouts.
