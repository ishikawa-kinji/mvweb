# Phase 2 Walkthrough — Database-Editor & Visuelle Asset-Picker

Phase 2 von `mvweb` wurde gemäß [Spezifikation.md](../Spezifikation.md) und [architecture.md](architecture.md) umgesetzt und verifiziert.

---

## 1. Was umgesetzt wurde

### Backend: Auth-geschützte Asset-API (`src/internal/projects/`, `src/internal/api/`)
- **[assets.go](../src/internal/projects/assets.go):**
  - Strikte Kategorie-Whitelists (`AllowedImageCategories`: 14 `img/*`-Ordner; `AllowedAudioCategories`: `bgm`, `bgs`, `me`, `se`).
  - `ListImageAssets` / `ResolveImageAsset`: listet `*.png` sortiert auf und schützt alle Dateizugriffe über `SafeJoin` + Dateiendungsprüfung.
  - `ListAudioAssets` / `ResolveAudioAsset`: gruppiert `.ogg` & `.m4a` nach Basisname inkl. Formatliste.
- **[asset_handlers.go](../src/internal/api/asset_handlers.go) & [server.go](../src/internal/api/server.go):**
  - `GET /api/v1/projects/{projectId}/assets/img/{category}` & `.../{filename}`
  - `GET /api/v1/projects/{projectId}/assets/audio/{category}` & `.../{filename}`
  - Alle Routen liegen hinter `RequireAuth` + `RequireProjectAccess(viewer)`.
- **Tests:** Neue Unit-Tests in [assets_test.go](../src/internal/projects/assets_test.go) sowie Erweiterung der Integrationstests in [api_test.go](../src/internal/api/api_test.go).

### Frontend: Globale visuelle Grafik- & Audio-Picker (`src/web/src/components/pickers/`)
Wiederverwendbar für Phase 2 (Database), Phase 3 (Event-Editor) und Phase 4 (Map-Editor):
- **`IconPicker.tsx`:** Pixelgenaue 32×32-Vorschau aus `IconSet.png`, anklickbares 16-Spalten-Raster mit Index-Eingabe und Clear-Funktion.
- **`FacePicker.tsx`:** 144×144-Ausschnitt aus 4×2-Face-Sheets inkl. Blatt-Auswahl.
- **`CharacterPicker.tsx`:** Unterstützt sowohl Standard-Sheets (4×2 Charaktere à 3×4 Frames) als auch Single-/Big-Sprites (`$`-Präfix, z. B. `!$Gate1.png`).
- **`BattlerPicker.tsx`:** Zeigt `sv_actors` als Frame `(0,0)` des 9×6-Sideview-Sheets sowie `enemies`/`sv_enemies` inkl. **Hue-Slider (0–360°)**.
- **`ImagePicker.tsx`:** Thumbnail-Picker für `titles1`, `titles2`, `battlebacks1`, `battlebacks2`, `parallaxes`, `tilesets` und `animations` (optional mit Hue-Slider).
- **`AudioPicker.tsx`:** Auswahl für `bgm`/`bgs`/`me`/`se` mit Volume-, Pitch- und Pan-Slidern sowie **Live-Vorschau (Play/Stop)** (automatische Auswahl `.ogg` / `.m4a`).

### Frontend: Vollständiger Database-Editor (`src/web/src/features/database/`)
- **State & Persistence (`DatabaseContext.tsx`):** Lädt alle 13 Datenbank-Dateien + `MapInfos.json` parallel, verfolgt `dirtyFiles` pro Datei, unterstützt *Speichern*, *Alle speichern*, *Verwerfen* und speichert über `PUT /api/v1/projects/{id}/data/{file}` (deterministische MV-JSON-Normalisierung).
- **Wiederverwendbare MV-Komponenten (`components/`):**
  - `EntryListPane.tsx`: Durchsuchbare 1-basierte Liste (Index `0` bleibt immer `null`), Aktionen *Neu*, *Duplizieren*, *Löschen/Leeren* (erhält MV-ID-Referenzen bei mittleren Einträgen), *Maximum ändern* (1–2000).
  - `TraitsTable.tsx`: Alle MV-Trait-Codes (11–64) mit dynamischen `dataId`-Dropdowns aus den echten Projektdaten (`System`, `States`, `Skills`).
  - `EffectsTable.tsx`: Alle MV-Effect-Codes (11–44) mit Prozent-/Wert-Einheiten.
  - `DamageSection.tsx`, `NoteEditor.tsx` (Monospace-Notetag-Editor), `RawJsonInspector.tsx` (Inspektion & Direktbearbeitung pro Eintrag) und `PreCommitDiffModal.tsx` (*Diff & Commit* direkt aus dem Database-Editor).
- **Alle 13 Editoren (Stufen A–C):**
  - *Stufe A:* `Actors`, `Classes` (inkl. Level-1/25/50/75/99-Kurven + linearer Interpolation & Learnings), `Items`, `Weapons`, `Armors`, `System` (General, Grafik & Audio, Typen, Schalter & Variablen, Begriffe).
  - *Stufe B:* `Skills`, `Enemies` (inkl. Hue-Battler, Drops & Aktionsmustern), `Troops` (inkl. **interaktiver Battle-Stage-Vorschau mit Drag-&-Drop-Positionierung**), `States`, `Animations` (inkl. Timings & SE-Picker).
  - *Stufe C:* `Tilesets` (9 Slots A–E mit Grafik-Pickern), `CommonEvents` (inkl. Befehls-Vorschau & Hinweis auf Phase 3).
- **Workspace & i18n:** Neuer aktiver Sidebar-Tab **Datenbank** in `ProjectWorkspacePage.tsx` (inkl. Dirty-Count-Badge) sowie vollständige DE/EN-Übersetzungen in `de.ts` / `en.ts`.

---

## 2. Verifikation & Testergebnisse

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| Go Unit- & Integrationstests | `cd src; go test -v ./...` | **PASS** (alle Pakete inkl. neuer Asset-Tests) |
| Frontend Typecheck | `cd src/web; bun run typecheck` | **PASS** (0 Fehler) |
| Frontend Production Build | `cd src/web; bun run build` | **PASS** (`src/internal/webui/dist/`, 1.80s) |
| CGo-freier Single-Binary-Build | `cd src; $env:CGO_ENABLED="0"; go build -o ..\mvweb.exe .\cmd\mvweb` | **PASS** (`mvweb.exe`, 19.3 MB) |

### End-to-End Smoke-Test (Asset-API gegen `projects/Project1`)
- `POST /api/v1/auth/login` → `200`
- `GET /api/v1/projects/Project1/assets/img/system` → `200` (enthält `IconSet`)
- `GET /api/v1/projects/Project1/assets/img/system/IconSet.png` → `200 image/png`
- `GET /api/v1/projects/Project1/assets/img/faces` → `200` (enthält `Actor1`)
- `GET /api/v1/projects/Project1/assets/audio/bgm` → `200` (enthält `Battle1` mit `m4a` und `ogg`)
- `GET /api/v1/projects/Project1/assets/audio/bgm/Battle1.ogg` → `200 audio/ogg`
- `GET /api/v1/projects/Project1/assets/img/invalidcat` → `400`
- `GET /api/v1/projects/Project1/assets/img/system/..%2F..%2FGame.rpgproject` → `400`
- `projects/Project1` Git-Status danach: **sauber**.
