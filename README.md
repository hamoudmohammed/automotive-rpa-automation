# Automotive RPA Automation

**Automatisierte Fahrzeugdatenerfassung und Auftragsvorbereitung mit UiPath**

Dieses Projekt demonstriert eine praxisnahe Robotic Process Automation (RPA)-Lösung für die Automobilbranche. Ein UiPath-Roboter liest täglich eingehende Fahrzeugdaten aus einer Excel-Datei (`vehicles.xlsx`), validiert die Einträge, erfasst gültige Fahrzeuge automatisiert über die Weboberfläche einer internen Fahrzeugverwaltung (**AutoManager**), unterscheidet zwischen Business- und System-Exceptions und erstellt abschließend einen strukturierten Automatisierungsbericht.

---

## Projektziele

- **Prozessautomatisierung:** Vollständige Übertragung von Fahrzeugdaten aus Excel in eine webbasierte Fahrzeugverwaltung ohne manuelle Eingabe.
- **Datenvalidierung:** Prüfung auf Pflichtfelder, gültige Wertebereiche (Baujahr, Kilometerstand, Preis) sowie gültiges VIN-Format und Dublettenprüfung.
- **Robustes Exception Handling:** Klare Trennung zwischen **Business Exceptions** (z. B. doppelte VIN, fehlende Daten) und **System Exceptions** (z. B. Browser-/Server-Timeout) inkl. `Retry Scope` und Screenshot-Aufnahme.
- **Transparenz & Reporting:** Protokollierung jeder einzelnen Zeile (`Status`, `ErrorMessage`, `ProcessedAt`) sowie Erstellung eines zusammenfassenden Abschlussberichts.

---

## Architektur & Ablauf

```mermaid
flowchart LR
    A["Excel: vehicles.xlsx"] --> B["UiPath Bot: ValidateData.xaml"]
    B -->|Gültig| C["UiPath Bot: ProcessVehicle.xaml"]
    B -->|Ungültig| D["Business Exception Log"]
    C --> E["AutoManager Web-App (Frontend + API)"]
    E --> F[("SQLite Datenbank")]
    C -->|Erfolg| G["Status: Success"]
    C -->|Fehler| H["Retry / Screenshot / Error Log"]
    G --> I["GenerateReport.xaml"]
    D --> I
    H --> I
    I --> J["Automatisierungsbericht (Excel/CSV)"]
```

Weitere Details befinden sich in [docs/architecture.md](docs/architecture.md), [docs/process-description.md](docs/process-description.md) und im [docs/uipath-implementation-guide.md](docs/uipath-implementation-guide.md).

---

## Projektstruktur

```text
automotive-rpa-automation/
├── .github/workflows/ci.yml    # GitHub Actions CI (Build, API-Tests & Excel-Generator-Check)
├── automation/                 # UiPath Studio Projekt (Main, ValidateData, ProcessVehicle, GenerateReport)
├── vehicle-management-app/     # Testumgebung: AutoManager Web-App (TypeScript, Node.js, SQLite, HTML/CSS/JS)
│   ├── frontend/               # Weboberfläche (Erfassen, Bearbeiten, Filter, Sortierung, Stats, CSV-Export)
│   ├── backend/                # Express REST-API & SQLite-Datenzugriff
│   ├── database/               # SQLite-Schema
│   ├── scripts/                # RPA-Helper-CLI (health, stats, seed, reset)
│   └── tests/                  # API-Integrationstests (node:test)
├── data/                       # Eingabedaten (vehicles.xlsx) & Generator-Skript
├── reports/                    # Generierte Ausführungsberichte
├── docs/                       # Prozessbeschreibung, Architektur & Screenshots
├── .gitignore
└── README.md
```

---

## Verwendete Technologien

| Komponente | Technologie | Zweck |
|---|---|---|
| RPA-Automatisierung | **UiPath Studio** | End-to-End UI- & Excel-Automatisierung |
| Datenquelle | **Excel (.xlsx)** | Eingabeliste & Ergebnisprotokoll |
| Web-Frontend | **HTML5, CSS3, Vanilla JS** | Weboberfläche „AutoManager“ mit stabilen UI-Selektoren |
| Backend-API | **Node.js, TypeScript, Express** | REST-API inkl. VIN-Dublettenprüfung |
| Datenbank | **SQLite** | Persistente Speicherung der erfassten Fahrzeuge |
| Tests & CI | **node:test, tsx, GitHub Actions** | Automatisierter TypeScript-Build, API-Integrationstests & Daten-Check |
| Versionierung | **Git & GitHub** | Versionskontrolle und Dokumentation |

---

## Schnellstart (Testumgebung)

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
npm run generate:10    # Erzeugt vehicles.xlsx mit 10 Testfahrzeugen (inkl. Fehlerfällen)
npm run generate:100   # Erzeugt vehicles.xlsx mit 100 Testfahrzeugen für Lasttests
```

### 3. UiPath Workflow ausführen

1. Ordner `automation/` in **UiPath Studio** öffnen.
2. Sicherstellen, dass `AutoManager` unter `http://localhost:3000` läuft.
3. `Main.xaml` ausführen und den Ergebnisbericht im Ordner `reports/` prüfen.

---

## Roadmap

- [x] Projektstruktur & Dokumentation
- [x] AutoManager Web-App (Frontend, TypeScript-Backend, SQLite, CRUD, Stats, Filter/Sort, CSV-Export, Bulk-Import)
- [x] API-Integrationstests, RPA-Hilfsskripte & GitHub Actions CI
- [x] Excel-Testdaten-Generator (`10` & `100` Fahrzeuge)
- [ ] UiPath Workflows (`Main`, `ValidateData`, `ProcessVehicle`, `GenerateReport`)
- [ ] End-to-End Testlauf mit 100 Fahrzeugen & Abschlussbericht
- [ ] Screenshots & Demo-Video
