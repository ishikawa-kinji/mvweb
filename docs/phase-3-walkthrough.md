# Phase 3 Walkthrough — Event-Editor (Visueller Block-Editor)

Phase 3 von `mvweb` wurde gemäß [Spezifikation.md](../Spezifikation.md) und [architecture.md](architecture.md) umgesetzt und verifiziert.

---

## 1. Was umgesetzt wurde

### Event-AST, Befehls-Katalog & verlustfreier Converter (`src/web/src/features/events/`)
- **[types.ts](../src/web/src/features/events/types.ts):** Vollständige Typen für Map-Events, Event-Seiten, Move-Routes und die verschachtelte Block-AST-Struktur (`EventBlock`).
- **[catalog.ts](../src/web/src/features/events/catalog.ts):** Fester Katalog mit ~100 RPG-Maker-MV-Event-Codes inkl. Kategorie, Farbe und lokalisierten Namen (DE/EN):
  - **35 vollständig implementierte Kernbefehle** (`101`, `102`, `103`, `104`, `108`, `111`, `112`, `113`, `115`, `117`, `118`, `119`, `121`, `122`, `123`, `125`, `126`, `127`, `128`, `129`, `201`, `205`, `221`, `222`, `223`, `230`, `231`, `235`, `241`, `242`, `245`, `249`, `250`, `355`, `356`).
  - Alle übrigen Codes werden sauber als *„Noch nicht implementiert“* markiert und beim Speichern zu 100 % verlustfrei erhalten.
- **[converter.ts](../src/web/src/features/events/converter.ts):** Verlustfreie Konvertierung zwischen der flachen `indent`-Liste des MV-JSONs und verschachtelten Event-Blöcken:
  - Mehrzeilige Befehle: `101`/`401`, `105`/`405`, `108`/`408` (trennt aufeinanderfolgende 6-Zeilen-Kommentarblöcke exakt), `355`/`655`.
  - Bewegungsrouten: `205`/`505` (generiert beim Speichern automatisch alle `505`-Begleitbefehle passend zu `moveRoute.list`).
  - Container: `111`/`411`/`412` (`Conditional Branch` inkl. `Else`), `102`/`402`/`403`/`404` (`Show Choices` inkl. `Cancel Branch`) und `112`/`413` (`Loop`).
- **[summary.ts](../src/web/src/features/events/summary.ts) & [defaults.ts](../src/web/src/features/events/defaults.ts):** Lesbare Block-Zusammenfassungen mit echten Namen aus `System.json`, `MapInfos.json`, `Items`, `Weapons`, `Armors`, `Actors` und `CommonEvents`.

### Visuelle Block-UI, Formulare & Drag & Drop (`src/web/src/features/events/components/`)
- **`EventBlockList.tsx`:** Farbcodierte, anfassbare Block-Liste im GDevelop-/Scratch-Stil:
  - Inline-Face-Vorschau bei `Show Text` (`101`).
  - Eingerückte, verschachtelte Drop-Zones für `Conditional Branch` (`Dann` / `Sonst`), `Show Choices` (`Wenn` / `Bei Abbruch`) und `Loop`.
  - **HTML5 Drag & Drop** über die gesamte Block-Hierarchie (umsortieren & in/aus Zweige verschieben) inkl. Zyklus-Schutz.
  - Aktionen pro Block: Bearbeiten (auch Doppelklick), Hoch/Runter, Duplizieren, Löschen.
- **`BlockEditModal.tsx`:** Vollständige visuelle Formulare für alle 35 Kernbefehle (inkl. `FacePicker`, `ImagePicker`, `AudioPicker`, Switch-/Variable-/Map-/Database-Dropdowns) — **ohne Raw-JSON**. Nicht implementierte Codes zeigen einen klaren Hinweis, dass sie verlustfrei erhalten bleiben.
- **`MoveRouteEditorModal.tsx`:** Visueller Editor für Bewegungsrouten (`205` und autonome Seitenbewegung) mit Quick-Add-Kategorien, Sortierung, `AudioPicker` für SE und Flags (`Repeat`, `Skippable`, `Wait`).
- **`CommandPickerModal.tsx`:** Durchsuchbare Befehlspalette nach Kategorien (Filter für „Nur vollständig unterstützte Befehle“).
- **`EventPageEditor.tsx`:** Tab-Leiste (`Seite 1`, `Seite 2`, …) mit *Neue Seite*, *Kopieren*, *Löschen*, Bedingungen, `CharacterPicker` + Blickrichtung, Optionen, Priorität, Trigger, autonomer Bewegung und eingebettetem `EventBlockList`.

### Workspace & Database-Integration
- **[MapEventsWorkspace.tsx](../src/web/src/features/events/MapEventsWorkspace.tsx):** Neuer aktiver Sidebar-Tab **Event-Editor** in [ProjectWorkspacePage.tsx](../src/web/src/features/projects/ProjectWorkspacePage.tsx) mit hierarchischer Map-Liste (`MapInfos.json`), Event-Verwaltung (*Neu*, *Duplizieren*, *Löschen*), Dirty-State-Indikator, *Verwerfen* und normalisiertem *Map speichern* (`PUT /data/MapXXX.json`).
- **Database-Integration:**
  - [CommonEventsEditor.tsx](../src/web/src/features/database/editors/CommonEventsEditor.tsx) nutzt jetzt direkt den visuellen `EventBlockList`-Editor.
  - [TroopsEditor.tsx](../src/web/src/features/database/editors/TroopsEditor.tsx) nutzt jetzt `EventBlockList` pro Battle-Event-Seite (inkl. *Neue Seite*).
- **i18n:** Vollständige DE/EN-Übersetzungen in `de.ts` und `en.ts`.

---

## 2. Verifikation & Testergebnisse

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| Bun Unit-Tests (Converter Round-Trip) | `cd src/web; bun test` | **PASS** (4/4 Tests, 14 `expect()`-Checks in 11 ms) — inkl. **100 % verlustfreiem Round-Trip** aller echten Events in `Project1/data/Map001.json` und `Map002.json` |
| Frontend Typecheck | `cd src/web; bun run typecheck` | **PASS** (0 Fehler) |
| Frontend Production Build | `cd src/web; bun run build` | **PASS** (`src/internal/webui/dist/`, 1.75s) |
| Go Unit- & Integrationstests | `cd src; go test ./...` | **PASS** (alle Pakete grün) |
| CGo-freier Single-Binary-Build | `cd src; $env:CGO_ENABLED="0"; go build -o ..\mvweb.exe .\cmd\mvweb` | **PASS** (`mvweb.exe`, 19.4 MB) |
| Testprojekt `projects/Project1` | `git status --porcelain` | **sauber** |
