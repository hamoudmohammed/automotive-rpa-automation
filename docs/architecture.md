# Systemarchitektur – Automotive RPA Automation

## 1. Überblick

Das Projekt besteht aus drei klar getrennten Schichten, um eine realistische Unternehmensumgebung abzubilden:

1. **Datenschicht (`data/` & `reports/`)**
   - Eingangsdatei `vehicles.xlsx` mit Rohdaten zu Fahrzeugen sowie Protokollspalten (`Status`, `ErrorMessage`, `ProcessedAt`).
   - Ausgangsberichte im Ordner `reports/`.
2. **Zielsystem (`vehicle-management-app/`)**
   - Eine leichtgewichtige Webanwendung (**AutoManager**), die ein internes Fahrzeugverwaltungssystem simuliert.
   - **Frontend:** HTML/CSS/JavaScript mit stabilen `id`- und `data-testid`-Attributen für zuverlässige UiPath-Selektoren; umfasst Erfassung, Bearbeitung, Suche, Sortierung, Hersteller-Filter, Bestandsstatistiken und CSV-Export.
   - **Backend:** Node.js + TypeScript + Express REST-API inkl. Bulk-Import, Filterung/Sortierung, Statistik-Aggregation und CSV-Export.
   - **Datenbank:** SQLite mit eindeutigem Index (`UNIQUE`) auf die Spalte `vin`.
   - **CLI-Helfer (`scripts/rpa-helper.mjs`):** Befehle für `health`, `stats`, `seed` und `reset` zur Vorbereitung und Auswertung von RPA-Testläufen.
3. **Automatisierungsschicht (`automation/`)**
   - Modular aufgebaute UiPath-Workflows:
     - `Main.xaml`: Steuerung, Schleifenlogik und Gesamt-Error-Handling.
     - `ValidateData.xaml`: Vorabprüfung der Excel-Zeile (Business Rules).
     - `ProcessVehicle.xaml`: Browser-Interaktion, Formularausfüllung, Retry-Mechanismus und Statusprüfung.
     - `GenerateReport.xaml`: Auswertung der Ergebnisse und Erstellung des Abschlussberichts.

## 2. API-Endpunkte der Testumgebung

| Methode | Endpunkt | Beschreibung |
|---|---|---|
| `GET` | `/api/health` | Prüft die Erreichbarkeit des Systems und liefert die aktuelle Fahrzeuganzahl |
| `GET` | `/api/vehicles` | Listet gespeicherte Fahrzeuge auf; unterstützt Suche (`q`), Filter (`hersteller`, `minPreis`, `maxPreis`, `minBaujahr`, `maxBaujahr`) sowie Sortierung (`sort`, `order`) |
| `GET` | `/api/vehicles/stats` | Liefert Bestandsmetriken (Gesamtanzahl, Gesamtwert, Ø Preis, Ø Kilometerstand, Aufschlüsselung nach Hersteller) |
| `GET` | `/api/vehicles/export` | Exportiert Fahrzeuge als CSV-Datei (`vehicles.csv`); unterstützt dieselben Filter- und Sortierparameter wie `GET /api/vehicles` |
| `GET` | `/api/vehicles/:id` | Lädt ein einzelnes Fahrzeug anhand seiner ID (`400` bei ungültiger ID, `404` wenn nicht vorhanden) |
| `POST` | `/api/vehicles` | Legt ein neues Fahrzeug an; gibt `409 Conflict` bei doppelter VIN und `400 Bad Request` bei ungültigen Daten zurück |
| `POST` | `/api/vehicles/bulk` | Importiert mehrere Fahrzeuge auf einmal und liefert eine Zusammenfassung (`created`, `duplicates`, `errors`) inkl. Detailergebnissen |
| `PUT` | `/api/vehicles/:id` | Aktualisiert ein bestehendes Fahrzeug inkl. Datenvalidierung und VIN-Eindeutigkeitsprüfung |
| `DELETE` | `/api/vehicles/:id` | Löscht ein einzelnes Fahrzeug (hilfreich für wiederholbare Testläufe) |
| `DELETE` | `/api/vehicles` | Setzt den gesamten Bestand zurück (Test-Reset) |

## 3. Exception-Konzept

- **Business Exception:** Fehler in den Fachdaten (z. B. leeres Pflichtfeld, ungültiger Preis, bereits vorhandene VIN). Der Datensatz wird als `Validation Error` bzw. `Duplicate` markiert und übersprungen; der Bot läuft weiter.
- **System Exception:** Technische Störung (z. B. Zielsystem nicht erreichbar, UI-Element nicht gefunden). Der Bot führt einen `Retry Scope` aus, erstellt bei endgültigem Fehlschlag einen Screenshot und fährt anschließend mit dem nächsten Fahrzeug fort.

## 4. Qualitätssicherung & CI

- **Integrationstests (`vehicle-management-app/tests/api.test.ts`):** Prüfen alle API-Endpunkte (CRUD, Validierung, Dubletten, Filterung/Sortierung, Statistiken, CSV-Export, Bulk-Import) gegen eine isolierte In-Memory-SQLite-Instanz.
- **GitHub Actions (`.github/workflows/ci.yml`):** Führt bei jedem Push und Pull Request auf `main` automatisch `npm run build`, `npm test` sowie eine Prüfung des Excel-Testdatengenerators (`npm run generate:10`) aus.
