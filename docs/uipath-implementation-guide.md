# UiPath Implementierungs- & Selektor-Leitfaden

Dieser Leitfaden dokumentiert alle stabilen UI-Selektoren der **AutoManager**-Weboberfläche, das exakte Spalten-Mapping zu `data/vehicles.xlsx` sowie die Argumente und Logik der vier UiPath-Workflows im Ordner `automation/`.

---

## 1. Voraussetzungen & Umgebung

- **Zielsystem:** `http://localhost:3000` (gestartet via `npm run dev` in `vehicle-management-app/`)
- **Healthcheck:** `GET http://localhost:3000/api/health` liefert `{ "status": "online", "service": "AutoManager", ... }`
- **Eingabedatei:** `data/vehicles.xlsx`
  - **Tabellenblatt (Sheet):** `Vehicles`
  - **Ausgabeordner für Berichte:** `reports/`
- **UiPath-Empfehlung:** Modern Design Experience (`Use Application/Browser`, `Type Into`, `Click`, `Check App State`, `Get Attribute`, `Get Text`)

---

## 2. Excel-Spalten-Mapping (`data/vehicles.xlsx`)

| Excel-Spalte | Typ | Richtung | Ziel-Feld in AutoManager (`id`) | Hinweis |
|---|---|---|---|---|
| `Hersteller` | String | Input | `input-hersteller` | Pflichtfeld |
| `Modell` | String | Input | `input-modell` | Pflichtfeld |
| `Baujahr` | Integer | Input | `input-baujahr` | `1980` bis `aktuelles Jahr + 1` |
| `Kilometer` | Integer | Input | `input-kilometerstand` | `0` bis `2.000.000` |
| `Preis` | Decimal | Input | `input-preis` | `> 0` |
| `VIN` | String | Input | `input-vin` | Genau 17 Zeichen (`^[A-Z0-9]{17}$`) |
| `Kennzeichen` | String | Input | `input-kennzeichen` | Pflichtfeld |
| `Status` | String | Output | – | `Success`, `Duplicate`, `Validation Error`, `System Error` |
| `ErrorMessage` | String | Output | – | Fehlermeldung bei Business-/System-Exception |
| `ProcessedAt` | String | Output | – | Zeitstempel (z. B. `yyyy-MM-dd HH:mm:ss`) |

> **Wichtig:** Zeilen, bei denen `Status` bereits befüllt ist, werden in `Main.xaml` übersprungen (Idempotenz bei Neustart).

---

## 3. UI-Selektor-Referenz (`AutoManager`)

Alle relevanten Elemente der Weboberfläche (`vehicle-management-app/frontend/index.html`) besitzen eindeutige und stabile `id`- sowie `data-testid`-Attribute.

### 3.1 Formular „Fahrzeug erfassen“ (`#view-create`)

| Element | `id` / `data-testid` | UiPath Selector | Aktivität |
|---|---|---|---|
| Hersteller | `input-hersteller` | `<webctrl id='input-hersteller' tag='INPUT' />` | `Type Into` (EmptyField = True) |
| Modell | `input-modell` | `<webctrl id='input-modell' tag='INPUT' />` | `Type Into` (EmptyField = True) |
| Baujahr | `input-baujahr` | `<webctrl id='input-baujahr' tag='INPUT' />` | `Type Into` (EmptyField = True) |
| Kennzeichen | `input-kennzeichen` | `<webctrl id='input-kennzeichen' tag='INPUT' />` | `Type Into` (EmptyField = True) |
| Kilometerstand | `input-kilometerstand` | `<webctrl id='input-kilometerstand' tag='INPUT' />` | `Type Into` (EmptyField = True) |
| Preis (€) | `input-preis` | `<webctrl id='input-preis' tag='INPUT' />` | `Type Into` (EmptyField = True) |
| VIN | `input-vin` | `<webctrl id='input-vin' tag='INPUT' />` | `Type Into` (EmptyField = True) |
| Speichern-Button | `btn-save-vehicle` | `<webctrl id='btn-save-vehicle' tag='BUTTON' />` | `Click` |
| Formular leeren | `btn-reset-form` | `<webctrl id='btn-reset-form' tag='BUTTON' />` | `Click` (optional nach Fehler) |

### 3.2 Status-Rückmeldung & Navigation

| Element | `id` / `data-testid` | UiPath Selector | Verwendung |
|---|---|---|---|
| Status-Banner | `status-banner` | `<webctrl id='status-banner' tag='DIV' />` | Ergebnisprüfung via `Get Attribute` (`data-status`) & `Get Text` |
| System-Status | `system-status` | `<webctrl id='system-status' tag='DIV' />` | Prüfen, ob Startseite geladen ist (`Check App State`) |
| Tab „Erfassen“ | `tab-create` | `<webctrl id='tab-create' tag='BUTTON' />` | Wechsel zur Eingabemaske |
| Tab „Bestand“ | `tab-list` | `<webctrl id='tab-list' tag='BUTTON' />` | Wechsel zur Fahrzeugübersicht |
| Fahrzeugzähler | `vehicle-count` | `<webctrl id='vehicle-count' tag='SPAN' />` | Anzahl gespeicherter Fahrzeuge auslesen |
| Suche im Bestand | `search-input` | `<webctrl id='search-input' tag='INPUT' />` | Filterung nach Hersteller, Modell, Kennzeichen oder VIN |
| Bestand zurücksetzen | `btn-clear-all` | `<webctrl id='btn-clear-all' tag='BUTTON' />` | Löscht alle Fahrzeuge (mit Browser-Confirm-Dialog) |

---

## 4. Auswertung des Status-Banners (`#status-banner`)

Nach dem Klick auf `#btn-save-vehicle` sendet das Frontend einen `POST /api/vehicles`-Request und aktualisiert das Element `#status-banner` mit dem Attribut `data-status`:

| HTTP-Status | `data-status` Attribut | CSS-Klasse | Bedeutung | Excel `Status` |
|---|---|---|---|---|
| `201 Created` | `success` | `status-banner success` | Fahrzeug wurde gespeichert, Formular automatisch geleert | `Success` |
| `409 Conflict` | `duplicate` | `status-banner duplicate` | VIN existiert bereits in SQLite | `Duplicate` |
| `400 Bad Request` | `error` | `status-banner error` | Server-Validierungsfehler | `Validation Error` |
| `500` / Netzwerkfehler | `error` | `status-banner error` | Server nicht erreichbar oder DB-Fehler | `System Error` |

**Empfohlene Prüfung in `ProcessVehicle.xaml`:**
1. Nach Klick auf `btn-save-vehicle` warten, bis `#status-banner` nicht mehr die Klasse `hidden` hat (z. B. `Check App State` auf `<webctrl id='status-banner' tag='DIV' data-status='*' />`).
2. Mit `Get Attribute` das Attribut `data-status` und mit `Get Text` den Meldungstext auslesen.
3. Bei `duplicate` oder `error` anschließend `btn-reset-form` klicken, damit das Formular für den nächsten Datensatz sauber geleert ist.

---

## 5. Workflow-Spezifikation (`automation/`)

### 5.1 `Main.xaml` (Orchestrator)
- **Ablauf:**
  1. Konfigurationsvariablen setzen (`strExcelPath`, `strAppUrl = "http://localhost:3000"`, `strReportFolder = "reports"`).
  2. `data/vehicles.xlsx` (Sheet `Vehicles`) via `Read Range Workbook` in `dtVehicles` laden.
  3. `For Each Row in Data Table`:
     - Falls `String.IsNullOrWhiteSpace(CurrentRow("Status").ToString)` falsch ist → Zeile überspringen.
     - `Invoke Workflow File: ValidateData.xaml`.
     - Bei gültigen Daten → `Invoke Workflow File: ProcessVehicle.xaml` (innerhalb `Try Catch`).
     - Spalten `Status`, `ErrorMessage`, `ProcessedAt` (`Now.ToString("yyyy-MM-dd HH:mm:ss")`) in `CurrentRow` schreiben.
  4. Aktualisierte `dtVehicles` zurück nach `data/vehicles.xlsx` schreiben.
  5. `Invoke Workflow File: GenerateReport.xaml`.

### 5.2 `ValidateData.xaml` (Business Rules)
- **Arguments:**
  - `in_Row` (`DataRow`)
  - `out_IsValid` (`Boolean`)
  - `out_ErrorMessage` (`String`)
- **Prüfregeln (synchron zu `vehicle-management-app/backend/server.ts`):**
  1. Pflichtfelder nicht leer: `Hersteller`, `Modell`, `Kennzeichen`, `VIN`.
  2. `Baujahr` ist eine Ganzzahl zwischen `1980` und `Now.Year + 1`.
  3. `Kilometer` ist numerisch und liegt zwischen `0` und `2000000`.
  4. `Preis` ist numerisch und `> 0`.
  5. `VIN` (getrimmt, Großbuchstaben) entspricht Regex `^[A-Z0-9]{17}$`.

### 5.3 `ProcessVehicle.xaml` (UI-Interaktion & Retry)
- **Arguments:**
  - `in_Row` (`DataRow`)
  - `in_AppUrl` (`String`)
  - `out_Status` (`String`)
  - `out_ErrorMessage` (`String`)
- **Ablauf:**
  - `Retry Scope` (z. B. `NumberOfRetries = 3`, `RetryInterval = 00:00:02`) für technische Systemfehler.
  - Formularfelder per `Type Into` ausfüllen, `btn-save-vehicle` klicken, `#status-banner` auswerten.
  - Bei `System.Exception`: `Take Screenshot` + `Save Image` nach `reports/error_<VIN>_<Timestamp>.png`, `out_Status = "System Error"`.

### 5.4 `GenerateReport.xaml` (Abschlussbericht)
- **Arguments:**
  - `in_dtVehicles` (`DataTable`)
  - `in_StartTime` (`DateTime`)
  - `in_ReportFolder` (`String`)
- **Kennzahlen im Bericht:**
  - Gesamtanzahl Zeilen
  - Erfolgreich (`Success`) + Erfolgsquote in %
  - Business Exceptions aufgeschlüsselt nach `Duplicate` und `Validation Error`
  - System Exceptions (`System Error`)
  - Gesamtlaufzeit (`Now - in_StartTime`)

---

## 6. Schnell-Checkliste vor einem Testlauf

1. Testdaten generieren (`cd data` → `npm run generate:10` oder `npm run generate:100`).
2. `AutoManager` starten (`cd vehicle-management-app` → `npm run dev`).
3. Optional Datenbank sauber zurücksetzen:
   ```bash
   curl -X DELETE http://localhost:3000/api/vehicles
   ```
4. `Main.xaml` in UiPath Studio starten und Ergebnis in `data/vehicles.xlsx` sowie `reports/` prüfen.
