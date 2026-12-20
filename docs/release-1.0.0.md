# Release Notes — `mvweb` v1.0.0

**Veröffentlichungsstand:** Version `1.0.0` (CGo-freie Single-Binary + Docker Compose)

Mit **v1.0.0** sind alle sechs Phasen aus [Spezifikation.md](file:///d:/Projects/mvweb/Spezifikation.md), die Ergonomie-/Vollbreiten-Verbesserungen aus Phase 7 sowie **100 % der RPG-Maker-MV-1.6.3-Event-Befehle (103/103)** vollständig umgesetzt.

---

## Höhepunkt v1.0.0: Vollständige Abdeckung aller 103 MV-Event-Befehle

Die verbleibenden 46 Befehle aus `Game_Interpreter` (`rpg_objects.js`) wurden exakt gemäß RPG-Maker-MV-1.6.3-Spezifikation ergänzt:

- **Nachricht & Fortschritt:** `105`/`405` Lauftext anzeigen, `124` Timer steuern
- **Systemeinstellungen:** `132` Kampf-BGM, `133` Sieg-ME, `134` Speicherzugriff, `135` Menüzugriff, `136` Zufallskämpfe, `137` Formation, `138` Fensterfarbe, `139` Niederlage-ME, `140` Fahrzeug-BGM
- **Bewegung, Charakter & Video:** `202` Fahrzeug-Position, `203` Event-Position, `204` Map scrollen, `206` Fahrzeug ein-/aussteigen, `216` Verfolger ändern, `217` Verfolger sammeln, `261` Video abspielen
- **Map:** `281` Map-Name anzeigen, `282` Tileset ändern, `283` Battleback ändern, `284` Parallax ändern, `285` Positions-Info abrufen
- **Szenensteuerung:** `301`/`601`–`604` Kampf starten (mit verschachtelten **Sieg / Flucht / Niederlage**-Zweigen!), `302`/`605` Shop öffnen (dynamische **Multi-Item-Artikelliste** für Items, Waffen & Rüstungen inkl. `Purchase Only`), `303` Namen eingeben
- **Akteur:** `315` EXP, `316` Level, `317` Parameter, `318` Skill, `319` Ausrüstung, `320` Name, `321` Klasse, `322` Akteur-Grafiken (Charakter/Face/SV-Battler), `323` Fahrzeug-Grafik, `324` Spitzname, `325` Profil, `326` TP
- **Kampf:** `331` Gegner-HP, `332` Gegner-MP, `333` Gegner-Zustand, `334` Gegner voll heilen, `335` Gegner erscheinen, `336` Gegner verwandeln, `337` Kampf-Animation, `339` Aktion erzwingen, `340` Kampf abbrechen, `342` Gegner-TP

### Geänderte / neue Dateien
- [types.ts](file:///d:/Projects/mvweb/src/web/src/features/events/types.ts): `ShopGood`, `hasBattleBranches`/`winBlocks`/`escapeBlocks`/`loseBlocks`, optionale DB-Tabellen (`classes`, `enemies`, `troops`, `animations`, `tilesets`) in `EventReferenceData`.
- [converter.ts](file:///d:/Projects/mvweb/src/web/src/features/events/converter.ts): Verlustfreies Parsing & Flattening von `301`/`601`–`604` und `302`/`605`.
- [EventBlockList.tsx](file:///d:/Projects/mvweb/src/web/src/features/events/components/EventBlockList.tsx): Verschachtelte **Bei Sieg / Bei Flucht / Bei Niederlage**-Container mit Drag & Drop.
- [catalog.ts](file:///d:/Projects/mvweb/src/web/src/features/events/catalog.ts): **103/103** Einträge auf `implemented: true`.
- [defaults.ts](file:///d:/Projects/mvweb/src/web/src/features/events/defaults.ts) & [summary.ts](file:///d:/Projects/mvweb/src/web/src/features/events/summary.ts): Exakte MV-1.6.3-Defaults & lesbare Zusammenfassungen.
- [BlockEditFormsExtra.tsx](file:///d:/Projects/mvweb/src/web/src/features/events/components/BlockEditFormsExtra.tsx) & [BlockEditModal.tsx](file:///d:/Projects/mvweb/src/web/src/features/events/components/BlockEditModal.tsx): Visuelle Formulare inkl. globaler Grafik-/Audio-Picker.
- [CommonEventsEditor.tsx](file:///d:/Projects/mvweb/src/web/src/features/database/editors/CommonEventsEditor.tsx), [TroopsEditor.tsx](file:///d:/Projects/mvweb/src/web/src/features/database/editors/TroopsEditor.tsx), [MapEventsWorkspace.tsx](file:///d:/Projects/mvweb/src/web/src/features/events/MapEventsWorkspace.tsx), [MapEditorWorkspace.tsx](file:///d:/Projects/mvweb/src/web/src/features/mapeditor/MapEditorWorkspace.tsx): Vollständige Referenzdaten durchgereicht.
- **Versions-Stempel `1.0.0`:** [package.json](file:///d:/Projects/mvweb/src/web/package.json), [server.go](file:///d:/Projects/mvweb/src/internal/api/server.go) (`/api/v1/health` → `{"status":"ok","version":"1.0.0"}`), [main.go](file:///d:/Projects/mvweb/src/cmd/mvweb/main.go) (`mvweb version`), [README.md](file:///d:/Projects/mvweb/README.md).
- **i18n:** [de.ts](file:///d:/Projects/mvweb/src/web/src/i18n/de.ts) & [en.ts](file:///d:/Projects/mvweb/src/web/src/i18n/en.ts) (`events.branchWin`, `events.branchEscape`, `events.branchLose`).

---

## Verifikation (v1.0.0)
- `bun test` → **14/14 PASS** (304 `expect()`-Checks, inkl. Test auf **100 % `COMMAND_CATALOG`-Abdeckung** & Round-Trip für `105`/`405`, `301`/`601`–`604`, `302`/`605` in [converter.test.ts](file:///d:/Projects/mvweb/src/web/src/features/events/converter.test.ts))
- `bun run typecheck` → **0 Fehler**
- `bun run build` → **PASS** (0 Chunk-Warnungen; `EventBlockList`: 142,64 kB / 27,96 kB gzip, `index.js`: 324,99 kB / 96,02 kB gzip)
- `go test ./...` → **PASS** (alle Pakete grün)
- `CGO_ENABLED=0 go build -o ..\mvweb.exe .\cmd\mvweb` → **PASS** (`mvweb.exe`, 20,39 MB)
- `.\mvweb.exe version` → **`mvweb 1.0.0`**
- `GET /api/v1/health` → **`{"status":"ok","version":"1.0.0"}`**
- `git -C d:\Projects\mvweb\projects\Project1 status --porcelain` → **CLEAN**
