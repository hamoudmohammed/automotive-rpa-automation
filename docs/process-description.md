# Prozessbeschreibung – Automatisierte Fahrzeugdatenerfassung

## 1. Ausgangssituation (Ist-Prozess)

Im Autohaus gehen täglich Fahrzeuglisten im Excel-Format ein (z. B. Neuzugänge, Leasingrückläufer oder Zukäufe). Mitarbeitende müssen jeden Datensatz manuell prüfen, in das interne Fahrzeugverwaltungssystem übertragen und auf Dubletten achten. Bei hohem Volumen ist dieser Prozess zeitintensiv und fehleranfällig.

## 2. Zielprozess (Soll-Prozess mit RPA)

Der UiPath-Roboter übernimmt die vollständige Erfassung:

1. **Einlesen:** `data/vehicles.xlsx` wird vollständig in eine `DataTable` geladen.
2. **Iteration:** Für jede Zeile wird geprüft, ob sie bereits verarbeitet wurde (`Status` leer).
3. **Datenvalidierung (`ValidateData.xaml`):**
   - Pflichtfelder vorhanden: `Hersteller`, `Modell`, `Baujahr`, `Kennzeichen`, `Kilometer`, `Preis`, `VIN`.
   - `Baujahr` liegt im gültigen Bereich (1980 bis aktuelles Jahr + 1).
   - `Kilometer` >= 0 und `Preis` > 0.
   - `VIN` entspricht dem 17-stelligen alphanumerischen Format.
4. **Systemeingabe (`ProcessVehicle.xaml`):**
   - Öffnen von `AutoManager` im Browser.
   - Ausfüllen aller Formularfelder via `Type Into`.
   - Speichern via `Click` auf „Fahrzeug speichern“.
   - Auslesen der Rückmeldung über `Check App State` (Erfolg, Duplikat oder Validierungsfehler).
5. **Protokollierung:**
   - Aktualisierung der Spalten `Status`, `ErrorMessage` und `ProcessedAt` direkt in der `DataTable`.
   - Bei technischen Fehlern: `Retry Scope` und Screenshot-Sicherung.
6. **Abschlussbericht (`GenerateReport.xaml`):**
   - Zurückschreiben der aktualisierten Excel-Datei.
   - Erstellung einer Zusammenfassung mit Gesamtanzahl, Erfolgsquote, Laufzeit und Fehleraufschlüsselung.

## 3. Fehlerbehandlung im Überblick

| Fehlerfall | Kategorie | Reaktion des Bots |
|---|---|---|
| Fehlende Pflichtfelder | Business Exception | Status = `Validation Error`, überspringen |
| Ungültiger Preis / Baujahr | Business Exception | Status = `Validation Error`, überspringen |
| Doppelte VIN im System | Business Exception | Status = `Duplicate`, überspringen |
| Webseite reagiert nicht | System Exception | `Retry Scope`, danach `System Error` + Screenshot |
| Speichern-Button fehlt | System Exception | Screenshot + `System Error`, weiter mit nächstem Fahrzeug |
