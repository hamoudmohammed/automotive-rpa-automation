# Systemarchitektur – Automotive RPA Automation

## 1. Überblick

Das Projekt besteht aus drei klar getrennten Schichten, um eine realistische Unternehmensumgebung abzubilden:

1. **Datenschicht (`data/` & `reports/`)**
   - Eingangsdatei `vehicles.xlsx` mit Rohdaten zu Fahrzeugen sowie Protokollspalten (`Status`, `ErrorMessage`, `ProcessedAt`).
   - Ausgangsberichte im Ordner `reports/`.
2. **Zielsystem (`vehicle-management-app/`)**
   - Eine leichtgewichtige Webanwendung (**AutoManager**), die ein internes Fahrzeugverwaltungssystem simuliert.
   - **Frontend:** HTML/CSS/JavaScript mit stabilen `id`- und `data-testid`-Attributen für zuverlässige UiPath-Selektoren.
   - **Backend:** Node.js + TypeScript + Express REST-API.
   - **Datenbank:** SQLite mit eindeutigem Index (`UNIQUE`) auf die Spalte `vin`.
3. **Automatisierungsschicht (`automation/`)**
   - Modular aufgebaute UiPath-Workflows:
     - `Main.xaml`: Steuerung, Schleifenlogik und Gesamt-Error-Handling.
     - `ValidateData.xaml`: Vorabprüfung der Excel-Zeile (Business Rules).
     - `ProcessVehicle.xaml`: Browser-Interaktion, Formularausfüllung, Retry-Mechanismus und Statusprüfung.
     - `GenerateReport.xaml`: Auswertung der Ergebnisse und Erstellung des Abschlussberichts.

## 2. API-Endpunkte der Testumgebung

| Methode | Endpunkt | Beschreibung |
|---|---|---|
| `GET` | `/api/health` | Prüft die Erreichbarkeit des Systems |
| `GET` | `/api/vehicles` | Gibt alle gespeicherten Fahrzeuge zurück (optional mit `?q=` Suchparameter) |
| `POST` | `/api/vehicles` | Legt ein neues Fahrzeug an; gibt `409 Conflict` bei doppelter VIN und `400 Bad Request` bei ungültigen Daten zurück |
| `DELETE` | `/api/vehicles/:id` | Löscht ein einzelnes Fahrzeug (hilfreich für wiederholbare Testläufe) |
| `DELETE` | `/api/vehicles` | Setzt den gesamten Bestand zurück (Test-Reset) |

## 3. Exception-Konzept

- **Business Exception:** Fehler in den Fachdaten (z. B. leeres Pflichtfeld, ungültiger Preis, bereits vorhandene VIN). Der Datensatz wird als `Validation Error` bzw. `Duplicate` markiert und übersprungen; der Bot läuft weiter.
- **System Exception:** Technische Störung (z. B. Zielsystem nicht erreichbar, UI-Element nicht gefunden). Der Bot führt einen `Retry Scope` aus, erstellt bei endgültigem Fehlschlag einen Screenshot und fährt anschließend mit dem nächsten Fahrzeug fort.
