# Automotive RPA Automation

[![CI](https://github.com/hamoudmohammed/automotive-rpa-automation/actions/workflows/ci.yml/badge.svg)](https://github.com/hamoudmohammed/automotive-rpa-automation/actions/workflows/ci.yml)
![UiPath Studio](https://img.shields.io/badge/RPA-UiPath%20Studio-FA4616?logo=uipath&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white)
![SQLite](https://img.shields.io/badge/Database-SQLite-003B57?logo=sqlite&logoColor=white)

**Automatisierte Fahrzeugdatenerfassung und Ergebnisprotokollierung mit UiPath**

Dieses Projekt demonstriert eine praxisnahe **Robotic Process Automation (RPA)**-Lösung für die Automobilbranche. Ein UiPath-Roboter liest Fahrzeugdaten aus einer Excel-Datei (`data/vehicles.xlsx`), erfasst die Fahrzeuge automatisiert über die Weboberfläche der eigenen Testanwendung **AutoManager**, wertet das UI-Feedback (Erfolg, Duplikat oder Validierungsfehler) aus und schreibt Status, Fehlermeldung sowie Zeitstempel pro Zeile zurück in Excel.

---

## Projektziele & Highlights

- **End-to-End UI- & Excel-Automatisierung:** Vollständige Übertragung von Fahrzeugdaten aus Excel in eine webbasierte Fahrzeugverwaltung ohne manuelle Eingabe (UiPath Modern Design & Object Repository).
- **Validierung & Dublettenprüfung:** Prüfung auf Pflichtfelder, gültige Wertebereiche (Baujahr, Kilometerstand, Preis), 17-stelliges VIN-Format sowie VIN-Dubletten.
- **Strukturierte Rückmeldung pro Datensatz:** Auswertung des `#status-banner` in der Weboberfläche und automatisches Zurückschreiben von `Status` (`Success`, `Duplicate`, `Validation Error`), `ErrorMessage` und `ProcessedAt` in `vehicles.xlsx`.
- **Realistische Full-Stack-Testumgebung:** Eigene TypeScript/Express/SQLite-Web-App mit stabilen Selektoren, REST-API, CLI-Hilfsskripten, Integrationstests und GitHub Actions CI.

---

## Architektur & Prozessablauf

```mermaid
flowchart LR
    A["Excel: data/vehicles.xlsx"] --> B["UiPath Bot: Main.xaml<br/>(Read Range + For Each Row)"]
    B --> C["AutoManager Web-App<br/>(Chrome UI + Object Repository)"]
    C --> D["Express REST-API"]
    D --> E[("SQLite Datenbank")]
    D --> F["Status-Banner (#status-banner)<br/>success / duplicate / error"]
    F --> G["UiPath Bot:<br/>Get Attribute & Get Text"]
    G --> H["Status, ErrorMessage &<br/>ProcessedAt zuweisen"]
    H --> I["Write Range Workbook<br/>(data/vehicles.xlsx)"]
```

Weiterführende Dokumentation:
- [Architekturübersicht](docs/architecture.md)
- [Prozessbeschreibung](docs/process-description.md)
- [UiPath Implementierungsleitfaden](docs/uipath-implementation-guide.md)

---

## Projektstruktur

```text
automotive-rpa-automation/
├── .github/workflows/ci.yml        # GitHub Actions CI (Build, API-Tests & Excel-Generator-Check)
├── automation/
│   └── AutomotiveRPA/              # UiPath Studio Projekt (.NET Windows)
│       ├── Main.xaml               # Hauptworkflow (Excel lesen, UI-Eingabe, Status auslesen, Excel schreiben)
│       ├── .objects/               # UiPath Object Repository (AutoManager UI-Elemente)
│       └── project.json            # Projektkonfiguration & Paketabhängigkeiten
├── vehicle-management-app/         # Testumgebung: AutoManager Web-App
│   ├── frontend/                   # HTML/CSS/JS UI (Erfassen, Bearbeiten, Suche, Filter, Sortierung, Stats, CSV)
│   ├── backend/                    # Express REST-API (TypeScript) & SQLite-Datenzugriff
│   ├── database/                   # SQLite-Schema (schema.sql)
│   ├── scripts/                    # RPA-Helper-CLI (health, stats, seed, reset)
│   └── tests/                      # API-Integrationstests (node:test)
├── data/                           # Eingabe-/Ergebnisdatei (vehicles.xlsx) & Testdaten-Generator
├── reports/                        # Geplante Ausführungsberichte
├── docs/                           # Architektur, Prozessbeschreibung & Screenshots
├── .gitignore
└── README.md
```

---

## Excel-Datenformat (`data/vehicles.xlsx`)

Das Arbeitsblatt **`Vehicles`** enthält sowohl die Eingabedaten als auch die vom Bot befüllten Ergebnisspalten:

| Spalten | Typ | Beschreibung |
|---|---|---|
| `Hersteller`, `Modell`, `Baujahr`, `Kilometer`, `Preis`, `VIN`, `Kennzeichen` | Eingabe | Fahrzeugdaten für die Erfassung in AutoManager |
| `Status` | Ausgabe (Bot) | `Success`, `Duplicate` oder `Validation Error` |
| `ErrorMessage` | Ausgabe (Bot) | Leerer Wert bei Erfolg, sonst Meldung aus dem `#status-banner` |
| `ProcessedAt` | Ausgabe (Bot) | Zeitstempel der Verarbeitung (`yyyy-MM-dd HH:mm:ss`) |

> Der mitgelieferte Generator (`npm run generate:10`) erzeugt neben gültigen Fahrzeugen bewusst **3 Negativ-Testfälle** (doppelte VIN, negativer Preis, fehlendes Pflichtfeld `Modell`), um Business Exceptions direkt zu testen.

---

## Voraussetzungen

- **Node.js** `>= 22` (empfohlen, entspricht der CI-Umgebung)
- **Google Chrome** inkl. aktivierter **UiPath Browser Extension**
- **UiPath Studio** (Windows, Modern UIAutomation & Excel Activities)

---

## Schnellstart

### 1. AutoManager Web-App starten

```bash
cd vehicle-management-app
npm install
npm run dev
```

Die Anwendung ist anschließend unter `http://localhost:3000` erreichbar.

**Funktionen der Weboberfläche:**
- Fahrzeuge erfassen, bearbeiten (`PUT /api/vehicles/:id`) und löschen
- Echtzeit-Suche, Sortierung (Preis, Baujahr, Kilometerstand, Hersteller) und klickbare Hersteller-Filter
- Bestandsstatistiken (Gesamtanzahl, Gesamtwert, Ø Preis, Ø Kilometerstand, Verteilung nach Hersteller)
- CSV-Export der aktuellen (auch gefilterten/sortierten) Fahrzeugliste

**Hilfsskripte & Tests (`vehicle-management-app/`):**

```bash
npm run build      # TypeScript-Typprüfung (tsc --noEmit)
npm test           # API-Integrationstests ausführen
npm run health     # Prüft, ob AutoManager erreichbar ist
npm run seed-db    # Legt 5 Beispielfahrzeuge über den Bulk-Endpunkt an
npm run stats      # Zeigt Bestandsstatistiken im Terminal an
npm run reset-db   # Setzt alle Fahrzeuge für einen neuen RPA-Lauf zurück
```

### 2. Testdaten (Excel) generieren

```bash
cd data
npm install
npm run generate:10    # Erzeugt data/vehicles.xlsx mit 10 Testfahrzeugen (inkl. Fehlerfällen)
npm run generate:100   # Erzeugt data/vehicles.xlsx mit 100 Testfahrzeugen für Lasttests
```

### 3. UiPath Workflow ausführen

1. `automation/AutomotiveRPA/project.json` in **UiPath Studio** öffnen.
2. Sicherstellen, dass **AutoManager** läuft und in **Google Chrome** unter `http://localhost:3000` geöffnet ist.
3. Optional: Vor einem frischen Durchlauf `npm run reset-db` im Ordner `vehicle-management-app/` ausführen.
4. Falls das Repository in einem anderen Pfad liegt, den Pfad zu `data/vehicles.xlsx` in `Read Range Workbook` / `Write Range Workbook` in `Main.xaml` anpassen.
5. `Main.xaml` starten und anschließend die aktualisierten Spalten `Status`, `ErrorMessage` und `ProcessedAt` in `data/vehicles.xlsx` prüfen.

---

## AutoManager REST-API (Kurzübersicht)

| Methode | Endpunkt | Beschreibung |
|---|---|---|
| `GET` | `/api/health` | Status-Check & aktuelle Fahrzeuganzahl |
| `GET` | `/api/vehicles` | Fahrzeugliste (inkl. Suche, Filter & Sortierung) |
| `GET` | `/api/vehicles/:id` | Einzelnes Fahrzeug per ID abrufen |
| `GET` | `/api/vehicles/vin/:vin` | Einzelnes Fahrzeug per 17-stelliger VIN prüfen |
| `GET` | `/api/vehicles/stats` | Bestandsstatistiken & Herstellerverteilung |
| `GET` | `/api/vehicles/export` | CSV-Export (respektiert aktive Filter/Sortierung) |
| `POST` | `/api/vehicles` | Neues Fahrzeug anlegen (inkl. Validierung & VIN-Check) |
| `POST` | `/api/vehicles/bulk` | Mehrere Fahrzeuge gesammelt anlegen |
| `PUT` | `/api/vehicles/:id` | Bestehendes Fahrzeug aktualisieren |
| `DELETE` | `/api/vehicles/:id` | Einzelnes Fahrzeug löschen |
| `DELETE` | `/api/vehicles` | Alle Fahrzeuge zurücksetzen (für RPA-Testläufe) |

---

## Verwendete Technologien

| Komponente | Technologie | Zweck |
|---|---|---|
| RPA-Automatisierung | **UiPath Studio** (Modern UIAutomation & Object Repository) | End-to-End Browser- & Excel-Automatisierung |
| Datenquelle & Protokoll | **Excel (.xlsx)** & **ExcelJS** | Eingabeliste, Testdaten-Generator & Ergebnisprotokoll |
| Web-Frontend | **HTML5, CSS3, Vanilla JS** | Weboberfläche „AutoManager“ mit stabilen UI-Selektoren |
| Backend-API | **Node.js 22, TypeScript, Express** | REST-API mit Eingabevalidierung & VIN-Dublettenprüfung |
| Datenbank | **SQLite** | Persistente Speicherung der erfassten Fahrzeuge |
| Tests & CI | **node:test, tsx, GitHub Actions** | Automatisierter TypeScript-Build, API-Tests & Daten-Check |
| Versionierung | **Git & GitHub** | Versionskontrolle und Dokumentation |

---

## Roadmap

- [x] Projektstruktur & Dokumentation
- [x] AutoManager Web-App (Frontend, TypeScript-Backend, SQLite, CRUD, Stats, Filter/Sort, CSV-Export, Bulk-Import, VIN-Lookup)
- [x] API-Integrationstests, RPA-Hilfsskripte & GitHub Actions CI
- [x] Excel-Testdaten-Generator (`10` & `100` Fahrzeuge inkl. Negativ-Testfällen)
- [x] UiPath Basis-Workflow (`Main.xaml`: Excel einlesen, AutoManager-Formulareingabe via Object Repository, `#status-banner` auswerten & Ergebnisse nach Excel zurückschreiben)
- [ ] Modularisierung (`ValidateData.xaml`, `ProcessVehicle.xaml`, `GenerateReport.xaml`) & Retry-/Screenshot-Exception-Handling
- [ ] End-to-End Lasttest mit 100 Fahrzeugen & separatem Abschlussbericht unter `reports/`
- [ ] Screenshots & Demo-Video
