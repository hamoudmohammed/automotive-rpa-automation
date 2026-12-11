import express, { Request, Response } from "express";
import path from "node:path";
import {
  CreateVehicleInput,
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

app.get("/api/vehicles", (req: Request, res: Response) => {
  const query = typeof req.query.q === "string" ? req.query.q : undefined;
  const vehicles = getAllVehicles(query);
  res.json({ count: vehicles.length, vehicles });
});

app.get("/api/vehicles/stats", (_req: Request, res: Response) => {
  res.json(getVehicleStats());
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
