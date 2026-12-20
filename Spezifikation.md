# Spezifikation: Self-Hosted RPG Maker MV Web-Editor

Zu verwendene Verzeichnisse:
- `./src/` -> enthält jeglichen Code für den Server, backend und Frontend
- `./projects/` -> dient als Testumfeld, das **PROJECTS_DIR** das während der Entwicklung und bei Tests verwendet wird. Es enthält bereits ein gültiges Projekt.
- `./docs/` -> Soll alle Markdown-Dokumente enthalten die das Projekt beschreiben, auch die Walkthroughs der einzelnen Phasen gehören dazu.


## 1. Projektziel & Grundprinzipien

* **Ziel:** Plattformunabhängiger Web-Editor für bestehende **RPG Maker MV**-Projekte, gehostet auf einem eigenen Server (funktioniert in jedem modernen Browser, ohne lokale File System Access API).
* **Lizenz- und Projektschutz:** Das Backend bietet **keine** Funktion zum Anlegen neuer Projekte. Neue Projekte müssen weiterhin mit der lizenzierten Original-Software erstellt und per Git in das konfigurierte Server-Verzeichnis gelegt werden.
* **Kompatibilität:** Alle Spiel-Daten (`/data/`, `/img/`, `/audio/`, `/js/`) bleiben für den originalen Windows-Editor nutzbar. Die Webapp nutzt ein deterministisches JSON-Formatting, um saubere Git-Diffs zu gewährleisten.
* **Architektur-Ziel:** Schlankes, CGo-freies **Go-Backend** (mit `net/http` oder `chi`, eingebettetem Frontend via `embed.FS` und pure-Go SQLite via `modernc.org/sqlite`) + modernes Frontend (TypeScript/SPA).

---

## 2. Übergreifendes Konzept: Projekt-Metadaten (`mvweb.json`)

Im Hauptverzeichnis jedes Projekts darf das Backend eine eigene Datei **`mvweb.json`** anlegen und pflegen.

* **Zweck:** Speichert ausschließlich Web-Editor-spezifische Einstellungen, die keinerlei Auswirkung auf das eigentliche Spiel haben.
* **Portabilität:** Ermöglicht das einfache Verschieben eines Projekts auf eine andere Server-Instanz, ohne Konfigurationen neu anlegen zu müssen.
* **Mögliche Inhalte:**
* Anzeigename/Beschreibung im Web-Dashboard
* Aktivierte/konfigurierte projektspezifische Editor-Plugins (für spätere Erweiterungen)
* Externe Editor-URL-Überschreibungen (z. B. projektbezogener Link zu einem Web-VSCode / `code-server`)
* Git- und Auto-Commit-Einstellungen (z. B. *Manual Commit* vs. *Auto-Commit-Intervall*)
* Optionale Hinweis-Banner oder Schutzregeln


* **Beispielstruktur:**

```json
{
  "schemaVersion": 1,
  "displayName": "Mein Aventurien-Projekt",
  "git": {
    "autoCommit": false,
    "autoCommitIntervalMinutes": 5
  },
  "externalEditors": {
    "pluginCodeUrlTemplate": "https://code.example.local/?folder=/projects/{{projectId}}&file=js/plugins/{{filename}}"
  },
  "editorPlugins": []
}

```

* **Hinweis:** Beim Playtest-Ausliefern (`/play/:projectId/...`) kann `mvweb.json` ignoriert oder explizit vom Zugriff ausgeschlossen werden.

---

## 3. Entwicklungs-Phasen (Roadmap)

### Phase 1: Backend-Fundament, Auth, Admin-UI & Projekt-Browser

* **Konfiguration:** Basisverzeichnis (`PROJECTS_DIR`), Port, Session-Secret und optionale `code-server`-URL-Vorlage per Config-Datei oder Environment-Variablen.
* **Projekt-Scanner:** Erkennt gültige MV-Projekte anhand von `Game.rpgproject` + `data/System.json`. Keine „Create Project“-Route.
* **Auth & RBAC (SQLite):**
* Passwort-Hashing mit `argon2id` oder `bcrypt`, HTTP-only Session-Cookies.
* Rollen: **`admin`** (User-/Rechteverwaltung, Git Push/Pull, Rollbacks), **`editor`** (lesen, bearbeiten, speichern, committen), **`viewer`** (Read-Only + Playtest).
* **Admin-UI im Web:** Benutzer anlegen, Passwörter zurücksetzen, Rollen und Projekt-Freigaben verwalten. Ein initiales CLI-Kommando/Env-Var wird nur einmalig für den ersten Admin-Account benötigt.
* Alle Projekt-, Datei-, Asset- und Playtest-Routen liegen hinter der Auth-Middleware.


* **Dateisicherheit & JSON-Normalisierung:** Strikter Path-Traversal-Schutz und deterministischer JSON-Formatter (beibehalten der MV-Formatierung).
* **Basis-Git-Integration (`os/exec`):**
* Status-Anzeige (`git status --porcelain`).
* *Phase 1–5:* Separates **Save** (Dateisystem) und manuelles **Commit** (mit eingeloggtem User als Git-Author).
* Optionale `git pull` / `git push`-Aktionen für Admins.


* **Playtest-Hosting:** Route `/play/:projectId/*` liefert die Original-`index.html` samt Assets auth-geschützt aus (Öffnen in neuem Tab oder iFrame).

### Phase 2: Database-Editor & Visuelle Asset-Picker

* **Umfang (`/data/`):**
* *Stufe A:* `System.json`, `Actors.json`, `Classes.json`, `Items.json`, `Weapons.json`, `Armors.json`
* *Stufe B:* `Skills.json`, `Enemies.json`, `Troops.json`, `States.json`, `Animations.json`
* *Stufe C:* `Tilesets.json`, `CommonEvents.json` (Verknüpfung zu Phase 3)


* **UI-Aufbau:** Kategorie-Tabs, durchsuchbare 1-basierte Listenansicht (Index `0` bleibt im JSON immer `null`), Aktionen für *Neu*, *Duplizieren*, *Löschen*, *Maximum ändern*.
* **MV-Eigenheiten:** Wiederverwendbare Tabellen-Komponenten für `traits` und `effects`, Monospace-Editor für Note-Felder (Notetags) sowie optionaler Raw-JSON-Inspektor pro Eintrag (für Power-User/Debugging).
* **Direkte Grafik-Picker (Global):** Überall dort, wo der originale MV-Editor Grafiken auswählt (`IconSet.png`, Faces, Character-Sprites, Battlers, Parallax, Title, Battlebacks etc.), bietet die Webapp eine **visuelle Auswahl-Vorschau**.
* **Workflow:** „Dirty State“-Indikator für ungespeicherte Änderungen + Diff-Ansicht vor dem manuellen Git-Commit.

### Phase 3: Event-Editor (Visueller Block-Editor)

* **Kein Raw-JSON für Endanwender:** Jeder RPG-Maker-MV-Event-Code erhält im Editor eine feste Block-Definition (Name, Kategorie, Farbe, Icon).
* **Block-UI (GDevelop-/Scratch-Stil):**
* Anfassbare, farblich kodierte **Event-Blöcke** mit Drag & Drop-Sortierung.
* Mehrzeilige Befehle (z. B. `Show Text` `101`/`401`, `Script` `355`/`655`) und Container (`Conditional Branch` `111`/`411`/`412`, `Show Choices` `102`/`402`/`404`, `Loop` `112`/`413`) werden visuell als zusammenhängende, verschachtelte Blöcke dargestellt. Die flache `indent`-Struktur des MV-JSONs wird beim Laden/Speichern im Hintergrund umgewandelt.


* **Abdeckung:**
* Die **20–30 wichtigsten Befehle** (Text, Choices, Switches, Variables, Self-Switches, Conditional Branch, Loop/Break, Exit, Common Event, Comment, Transfer Player, Set Movement Route, Wait, Fade, Audio BGM/BGS/ME/SE, Script, Plugin Command etc.) bekommen vollständige visuelle Bearbeitungsformulare inkl. direkter Namen aus `System.json` / `MapInfos.json` und visueller Grafik-Picker.
* Alle übrigen Event-Codes werden bereits als sauber beschrifteter Block mit *„Not implemented yet“*-Hinweis vorbereitet und beim Speichern verlustfrei erhalten.


* **Event-Seiten:** Tab-Leiste (`Page 1`, `Page 2` …) mit Bedingungen, Image-Picker, Trigger, Priority, Movement und Options. Gilt für Map-Events ebenso wie für `CommonEvents.json`.

### Phase 4: Map-Editor (Exakte visuelle Parität)

* **Oberstes Ziel:** Das gerenderte Ergebnis der Map (Autotiles, Layer-Reihenfolge, Schatten, Regionen) muss für den User **optisch exakt wie im RPG Maker MV** aussehen. Die interne Rendering-Umsetzung (z. B. **PixiJS**) ist frei wählbar, solange das gespeicherte JSON kompatibel bleibt.
* **Flexible Layout-Panels:** Angedockte **Map-Liste** (`MapInfos.json`-Baum) und **Tileset-Ansicht** (`A`–`E` + `R` Regions) sind jeweils in der Größe veränderbar (Resizable Split-Panes) und einzeln ein-/ausblendbar.
* **Werkzeuge:** Stift, Rechteck, Ellipse, Flood-Fill, Radierer, Pipette, Undo/Redo-Stack sowie Umschalter für *Map-Edit*, *Event-Edit* und *Region-Overlay*.
* **Rechtsklick-Kontextmenü:**
* *Set Starting Position* (Player, Boat, Ship, Airship)
* *Copy / Cut / Paste* von Events (inkl. Map-übergreifend)
* **Vorbereiteter Plugin-Hook:** Definierte Schnittstelle, über die spätere *Editor-Plugins* eigene Einträge in das Rechtsklick-Menü einhängen können.


* **Interaktion:** Doppelklick auf Events öffnet direkt den Block-Event-Editor aus Phase 3; Events lassen sich per Drag & Drop verschieben.

### Phase 5: Ressourcen-Manager & Plugin-Manager

* **Ressourcen-Manager (`/img/` & `/audio/`):**
* Orientiert am originalen MV-Ressourcen-Manager, erweitert um **Drag & Drop-Upload mit Backend-Prüfung** (erlaubte Dateitypen PNG/OGG/M4A, Größenlimit, Path-Traversal-Schutz).
* Bild-Vorschau (Auflösung/Dateigröße) und integrierter Audio-Player (inkl. Hinweis bei fehlendem `.ogg`/`.m4a`-Gegenstück).
* **Referenz-Check vor dem Löschen:** Warnt, falls ein Asset noch in `data/*.json` verwendet wird.


* **Plugin-Manager (`js/plugins.js` & `js/plugins/`):**
* Verwaltung der **Spiel-Plugins** (Upload mit Prüfung, Aktivieren/Deaktivieren, Bearbeiten der Plugin-Parameter).
* **Web-VSCode-Integration:** Konfigurierbarer Button pro Plugin, der die Datei direkt in einem selbstgehosteten Web-VSCode (z. B. `code-server`) öffnet.


* **Abgrenzung:** *Editor-Plugins* (für die Webapp selbst, z. B. das Rechtsklick-Menü in Phase 4) sind strikt von den Spiel-Plugins getrennt und werden in einem eigenen Folgeprojekt spezifiziert.

### Phase 6: Echtzeit-Kollaboration, Auto-Commit & File-Watcher

* **Stufe A – Presence & Soft-Locking (WebSocket):**
* Anzeige, welche User gerade online sind und welche Datei/Map geöffnet ist.
* Soft-Locking / Warnhinweis bei gleichzeitiger Bearbeitung derselben Datei, um Konflikte zu vermeiden.


* **Stufe B – Echtzeit-Kollaboration (Google-Docs-Modus):**
* Integration von **Yjs** (CRDT) über WebSocket direkt am eigenen Go-Backend (kein externer SaaS-Dienst nötig).
* Live-Zusammenführung bei Datenbank-Einträgen, Event-Blöcken und Map-Tiles (inkl. optionaler Live-Cursor).


* **Übergang zu Auto-Commit:**
* Umstellung von manuellem Commit auf **Debounced Auto-Commit** (z. B. nach konfigurierbarem Intervall aus `mvweb.json` oder beim Schließen des Projekts), damit sich normale User nicht mit Git beschäftigen müssen.
* **Admin-History & Rollback:** Übersichtliche Commit-Historie für Admins zum Zurücksetzen einzelner Dateien oder des Projektstands.


* **Externe Änderungen (File-Watcher):**
* Ein Watcher (z. B. `fsnotify` in Go) erkennt, wenn Dateien außerhalb der Webapp (z. B. über den Windows-MV-Editor / `git pull`) geändert wurden, und benachrichtigt offene Browser-Sessions zum sicheren Neuladen.



---

### Empfohlener Startpunkt in Antigravity

Starte mit **Phase 1**: Lege das Go-Grundgerüst an, richte SQLite (Auth/Admin-UI), den Projekt-Scanner (inkl. optionalem Lesen/Schreiben der `mvweb.json`), die JSON-Normalisierung und das auth-geschützte `/play/:projectId/`-Hosting ein. Sobald du dich einloggen, ein Projekt auswählen und es im Browser starten kannst, steht das komplette Fundament für Phase 2 bis 6.