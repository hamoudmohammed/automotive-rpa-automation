import express, { Request, Response } from "express";
import path from "node:path";
import {
  CreateVehicleInput,
  SortOrder,
  VehicleQueryOptions,
  VehicleSortField,
  deleteAllVehicles,
  deleteVehicleById,
  findVehicleById,
  findVehicleByVin,
  getAllVehicles,
  getVehicleCount,
  getVehicleStats,
  insertVehicle,
  updateVehicleById,
} from "./db.js";

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json());

const frontendDir = path.resolve(process.cwd(), "frontend");
app.use(express.static(frontendDir));

function validateVehiclePayload(body: Record<string, unknown>): {
  valid: boolean;
  errors: string[];
  data?: CreateVehicleInput;
} {
  const errors: string[] = [];

  const hersteller = String(body.hersteller ?? "").trim();
  const modell = String(body.modell ?? "").trim();
  const kennzeichen = String(body.kennzeichen ?? "").trim().toUpperCase();
  const vin = String(body.vin ?? "").trim().toUpperCase();

  const baujahr = Number(body.baujahr);
  const kilometerstand = Number(body.kilometerstand);
  const preis = Number(body.preis);

  const maxYear = new Date().getFullYear() + 1;

  if (!hersteller) errors.push("Hersteller ist ein Pflichtfeld.");
  if (!modell) errors.push("Modell ist ein Pflichtfeld.");
  if (!kennzeichen) errors.push("Kennzeichen ist ein Pflichtfeld.");

  if (!Number.isInteger(baujahr) || baujahr < 1980 || baujahr > maxYear) {
    errors.push(`Baujahr muss zwischen 1980 und ${maxYear} liegen.`);
  }

  if (Number.isNaN(kilometerstand) || kilometerstand < 0 || kilometerstand > 2000000) {
    errors.push("Kilometerstand muss eine gültige Zahl >= 0 sein.");
  }

  if (Number.isNaN(preis) || preis <= 0) {
    errors.push("Preis (€) muss größer als 0 sein.");
  }

  if (!/^[A-Z0-9]{17}$/.test(vin)) {
    errors.push("VIN muss genau 17 alphanumerische Zeichen enthalten.");
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    data: {
      hersteller,
      modell,
      baujahr,
      kennzeichen,
      kilometerstand: Math.round(kilometerstand),
      preis,
      vin,
    },
  };
}

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({
    status: "online",
    service: "AutoManager",
    vehicleCount: getVehicleCount(),
    timestamp: new Date().toISOString(),
  });
});

const ALLOWED_SORT_FIELDS = new Set<VehicleSortField>([
  "id",
  "hersteller",
  "modell",
  "baujahr",
  "kilometerstand",
  "preis",
]);

function parseVehicleQuery(query: Request["query"]): {
  valid: boolean;
  error?: string;
  options?: VehicleQueryOptions;
} {
  const options: VehicleQueryOptions = {};

  if (typeof query.q === "string" && query.q.trim().length > 0) {
    options.q = query.q.trim();
  }

  if (typeof query.hersteller === "string" && query.hersteller.trim().length > 0) {
    options.hersteller = query.hersteller.trim();
  }

  const parseNumberParam = (raw: unknown, name: string, integerOnly = false): { ok: boolean; value?: number; error?: string } => {
    if (raw === undefined || raw === "") return { ok: true };
    if (typeof raw !== "string") return { ok: false, error: `Ungültiger Parameter '${name}'.` };
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0 || (integerOnly && !Number.isInteger(parsed))) {
      return { ok: false, error: `Ungültiger Wert für '${name}'.` };
    }
    return { ok: true, value: parsed };
  };

  const minPreis = parseNumberParam(query.minPreis, "minPreis");
  if (!minPreis.ok) return { valid: false, error: minPreis.error };
  if (minPreis.value !== undefined) options.minPreis = minPreis.value;

  const maxPreis = parseNumberParam(query.maxPreis, "maxPreis");
  if (!maxPreis.ok) return { valid: false, error: maxPreis.error };
  if (maxPreis.value !== undefined) options.maxPreis = maxPreis.value;

  if (
    options.minPreis !== undefined &&
    options.maxPreis !== undefined &&
    options.minPreis > options.maxPreis
  ) {
    return { valid: false, error: "'minPreis' darf nicht größer als 'maxPreis' sein." };
  }

  const minBaujahr = parseNumberParam(query.minBaujahr, "minBaujahr", true);
  if (!minBaujahr.ok) return { valid: false, error: minBaujahr.error };
  if (minBaujahr.value !== undefined) options.minBaujahr = minBaujahr.value;

  const maxBaujahr = parseNumberParam(query.maxBaujahr, "maxBaujahr", true);
  if (!maxBaujahr.ok) return { valid: false, error: maxBaujahr.error };
  if (maxBaujahr.value !== undefined) options.maxBaujahr = maxBaujahr.value;

  if (
    options.minBaujahr !== undefined &&
    options.maxBaujahr !== undefined &&
    options.minBaujahr > options.maxBaujahr
  ) {
    return { valid: false, error: "'minBaujahr' darf nicht größer als 'maxBaujahr' sein." };
  }

  if (query.sort !== undefined && query.sort !== "") {
    if (typeof query.sort !== "string" || !ALLOWED_SORT_FIELDS.has(query.sort as VehicleSortField)) {
      return {
        valid: false,
        error: `Ungültiges Sortierfeld. Erlaubt: ${Array.from(ALLOWED_SORT_FIELDS).join(", ")}.`,
      };
    }
    options.sort = query.sort as VehicleSortField;
  }

  if (query.order !== undefined && query.order !== "") {
    const normalizedOrder = typeof query.order === "string" ? query.order.toLowerCase() : "";
    if (normalizedOrder !== "asc" && normalizedOrder !== "desc") {
      return { valid: false, error: "Ungültige Sortierreihenfolge. Erlaubt: asc, desc." };
    }
    options.order = normalizedOrder as SortOrder;
  }

  return { valid: true, options };
}

app.get("/api/vehicles", (req: Request, res: Response) => {
  const parsed = parseVehicleQuery(req.query);
  if (!parsed.valid || !parsed.options) {
    res.status(400).json({ code: "INVALID_QUERY", message: parsed.error || "Ungültige Abfrageparameter." });
    return;
  }

  const vehicles = getAllVehicles(parsed.options);
  res.json({ count: vehicles.length, vehicles });
});

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

app.get("/api/vehicles/stats", (_req: Request, res: Response) => {
  res.json(getVehicleStats());
});

app.get("/api/vehicles/export", (req: Request, res: Response) => {
  const parsed = parseVehicleQuery(req.query);
  if (!parsed.valid || !parsed.options) {
    res.status(400).json({ code: "INVALID_QUERY", message: parsed.error || "Ungültige Abfrageparameter." });
    return;
  }

  const vehicles = getAllVehicles(parsed.options);
  const header = "id,hersteller,modell,baujahr,kennzeichen,kilometerstand,preis,vin,created_at";
  const rows = vehicles.map((v) =>
    [
      v.id,
      v.hersteller,
      v.modell,
      v.baujahr,
      v.kennzeichen,
      v.kilometerstand,
      v.preis,
      v.vin,
      v.created_at,
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  const csv = [header, ...rows].join("\n") + "\n";
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="vehicles.csv"');
  res.send(csv);
});

app.get("/api/vehicles/vin/:vin", (req: Request, res: Response) => {
  const vin = String(req.params.vin ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9]{17}$/.test(vin)) {
    res.status(400).json({
      code: "INVALID_VIN",
      message: "VIN muss genau 17 alphanumerische Zeichen enthalten.",
    });
    return;
  }

  const vehicle = findVehicleByVin(vin);
  if (!vehicle) {
    res.status(404).json({
      code: "NOT_FOUND",
      message: `Fahrzeug mit VIN ${vin} nicht gefunden.`,
    });
    return;
  }

  res.json({ vehicle });
});

app.get("/api/vehicles/:id", (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ code: "INVALID_ID", message: "Ungültige Fahrzeug-ID." });
    return;
  }

  const vehicle = findVehicleById(id);
  if (!vehicle) {
    res.status(404).json({ code: "NOT_FOUND", message: "Fahrzeug nicht gefunden." });
    return;
  }

  res.json({ vehicle });
});

app.post("/api/vehicles/bulk", (req: Request, res: Response) => {
  const items = Array.isArray(req.body) ? req.body : req.body?.vehicles;
  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({
      code: "INVALID_PAYLOAD",
      message: "Erwartet wird ein nicht-leeres Array von Fahrzeugen (Body oder Feld 'vehicles').",
    });
    return;
  }

  let created = 0;
  let duplicates = 0;
  let errors = 0;
  const results: Array<Record<string, unknown>> = [];

  for (let index = 0; index < items.length; index++) {
    const rawItem = items[index];
    const payload =
      rawItem && typeof rawItem === "object" ? (rawItem as Record<string, unknown>) : {};
    const validation = validateVehiclePayload(payload);

    if (!validation.valid || !validation.data) {
      errors++;
      results.push({
        index,
        status: "validation_error",
        vin: String(payload.vin ?? "").trim().toUpperCase(),
        errors: validation.errors,
      });
      continue;
    }

    const existing = findVehicleByVin(validation.data.vin);
    if (existing) {
      duplicates++;
      results.push({
        index,
        status: "duplicate",
        vin: validation.data.vin,
        message: `Duplicate VIN: Fahrzeug mit VIN ${validation.data.vin} existiert bereits im System.`,
      });
      continue;
    }

    try {
      const inserted = insertVehicle(validation.data);
      created++;
      results.push({
        index,
        status: "created",
        vehicle: inserted,
      });
    } catch (err) {
      errors++;
      const message = err instanceof Error ? err.message : "Unbekannter Datenbankfehler";
      results.push({
        index,
        status: "system_error",
        vin: validation.data.vin,
        message,
      });
    }
  }

  res.status(200).json({
    code: "BULK_PROCESSED",
    summary: {
      total: items.length,
      created,
      duplicates,
      errors,
    },
    results,
  });
});

app.post("/api/vehicles", (req: Request, res: Response) => {
  const validation = validateVehiclePayload(req.body ?? {});

  if (!validation.valid || !validation.data) {
    res.status(400).json({
      code: "VALIDATION_ERROR",
      message: validation.errors.join(" "),
      errors: validation.errors,
    });
    return;
  }

  const existing = findVehicleByVin(validation.data.vin);
  if (existing) {
    res.status(409).json({
      code: "DUPLICATE_VIN",
      message: `Duplicate VIN: Fahrzeug mit VIN ${validation.data.vin} existiert bereits im System.`,
    });
    return;
  }

  try {
    const created = insertVehicle(validation.data);
    res.status(201).json({
      code: "CREATED",
      message: `Fahrzeug ${created.hersteller} ${created.modell} (${created.vin}) erfolgreich gespeichert.`,
      vehicle: created,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unbekannter Datenbankfehler";
    res.status(500).json({
      code: "SYSTEM_ERROR",
      message: `Interner Fehler beim Speichern: ${message}`,
    });
  }
});

app.put("/api/vehicles/:id", (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ code: "INVALID_ID", message: "Ungültige Fahrzeug-ID." });
    return;
  }

  const existingById = findVehicleById(id);
  if (!existingById) {
    res.status(404).json({ code: "NOT_FOUND", message: "Fahrzeug nicht gefunden." });
    return;
  }

  const validation = validateVehiclePayload(req.body ?? {});
  if (!validation.valid || !validation.data) {
    res.status(400).json({
      code: "VALIDATION_ERROR",
      message: validation.errors.join(" "),
      errors: validation.errors,
    });
    return;
  }

  const existingByVin = findVehicleByVin(validation.data.vin);
  if (existingByVin && existingByVin.id !== id) {
    res.status(409).json({
      code: "DUPLICATE_VIN",
      message: `Duplicate VIN: Fahrzeug mit VIN ${validation.data.vin} existiert bereits im System.`,
    });
    return;
  }

  try {
    const updated = updateVehicleById(id, validation.data);
    if (!updated) {
      res.status(404).json({ code: "NOT_FOUND", message: "Fahrzeug nicht gefunden." });
      return;
    }

    res.json({
      code: "UPDATED",
      message: `Fahrzeug ${updated.hersteller} ${updated.modell} (${updated.vin}) erfolgreich aktualisiert.`,
      vehicle: updated,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unbekannter Datenbankfehler";
    res.status(500).json({
      code: "SYSTEM_ERROR",
      message: `Interner Fehler beim Aktualisieren: ${message}`,
    });
  }
});

app.delete("/api/vehicles/:id", (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ code: "INVALID_ID", message: "Ungültige Fahrzeug-ID." });
    return;
  }

  const deleted = deleteVehicleById(id);
  if (!deleted) {
    res.status(404).json({ code: "NOT_FOUND", message: "Fahrzeug nicht gefunden." });
    return;
  }

  res.json({ code: "DELETED", message: "Fahrzeug gelöscht." });
});

app.delete("/api/vehicles", (_req: Request, res: Response) => {
  const removed = deleteAllVehicles();
  res.json({ code: "CLEARED", removed, message: `${removed} Fahrzeuge entfernt.` });
});

app.listen(PORT, () => {
  console.log(`AutoManager läuft auf http://localhost:${PORT}`);
});
