import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export interface Vehicle {
  id: number;
  hersteller: string;
  modell: string;
  baujahr: number;
  kennzeichen: string;
  kilometerstand: number;
  preis: number;
  vin: string;
  created_at: string;
}

export interface CreateVehicleInput {
  hersteller: string;
  modell: string;
  baujahr: number;
  kennzeichen: string;
  kilometerstand: number;
  preis: number;
  vin: string;
}

export interface ManufacturerStat {
  hersteller: string;
  count: number;
  totalValue: number;
  averagePrice: number;
}

export interface VehicleStats {
  totalVehicles: number;
  totalValue: number;
  averagePrice: number;
  averageMileage: number;
  byManufacturer: ManufacturerStat[];
}

const dbDir = path.resolve(process.cwd(), "database");
const dbPath = process.env.DB_PATH || path.join(dbDir, "automanager.db");
const schemaPath = path.join(dbDir, "schema.sql");

if (dbPath !== ":memory:") {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
}

const db = new DatabaseSync(dbPath);
const schemaSql = fs.readFileSync(schemaPath, "utf-8");
db.exec(schemaSql);

export function getAllVehicles(searchQuery?: string): Vehicle[] {
  if (searchQuery && searchQuery.trim().length > 0) {
    const pattern = `%${searchQuery.trim()}%`;
    const stmt = db.prepare(`
      SELECT id, hersteller, modell, baujahr, kennzeichen, kilometerstand, preis, vin, created_at
      FROM vehicles
      WHERE hersteller LIKE ?
         OR modell LIKE ?
         OR kennzeichen LIKE ?
         OR vin LIKE ?
         OR CAST(baujahr AS TEXT) LIKE ?
      ORDER BY id DESC
    `);
    return stmt.all(pattern, pattern, pattern, pattern, pattern) as unknown as Vehicle[];
  }

  const stmt = db.prepare(`
    SELECT id, hersteller, modell, baujahr, kennzeichen, kilometerstand, preis, vin, created_at
    FROM vehicles
    ORDER BY id DESC
  `);
  return stmt.all() as unknown as Vehicle[];
}

export function findVehicleById(id: number): Vehicle | undefined {
  const stmt = db.prepare(`
    SELECT id, hersteller, modell, baujahr, kennzeichen, kilometerstand, preis, vin, created_at
    FROM vehicles
    WHERE id = ?
  `);
  return stmt.get(id) as unknown as Vehicle | undefined;
}

export function findVehicleByVin(vin: string): Vehicle | undefined {
  const stmt = db.prepare(`
    SELECT id, hersteller, modell, baujahr, kennzeichen, kilometerstand, preis, vin, created_at
    FROM vehicles
    WHERE UPPER(vin) = UPPER(?)
  `);
  return stmt.get(vin) as unknown as Vehicle | undefined;
}

export function insertVehicle(input: CreateVehicleInput): Vehicle {
  const stmt = db.prepare(`
    INSERT INTO vehicles (hersteller, modell, baujahr, kennzeichen, kilometerstand, preis, vin)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    input.hersteller,
    input.modell,
    input.baujahr,
    input.kennzeichen,
    input.kilometerstand,
    input.preis,
    input.vin
  );

  const selectStmt = db.prepare(`
    SELECT id, hersteller, modell, baujahr, kennzeichen, kilometerstand, preis, vin, created_at
    FROM vehicles
    WHERE id = ?
  `);
  return selectStmt.get(result.lastInsertRowid) as unknown as Vehicle;
}

export function updateVehicleById(id: number, input: CreateVehicleInput): Vehicle | undefined {
  const stmt = db.prepare(`
    UPDATE vehicles
    SET hersteller = ?, modell = ?, baujahr = ?, kennzeichen = ?, kilometerstand = ?, preis = ?, vin = ?
    WHERE id = ?
  `);
  const result = stmt.run(
    input.hersteller,
    input.modell,
    input.baujahr,
    input.kennzeichen,
    input.kilometerstand,
    input.preis,
    input.vin,
    id
  );

  if (Number(result.changes) === 0) {
    return undefined;
  }

  return findVehicleById(id);
}

export function deleteVehicleById(id: number): boolean {
  const stmt = db.prepare("DELETE FROM vehicles WHERE id = ?");
  const result = stmt.run(id);
  return Number(result.changes) > 0;
}

export function deleteAllVehicles(): number {
  const stmt = db.prepare("DELETE FROM vehicles");
  const result = stmt.run();
  return Number(result.changes);
}

export function getVehicleCount(): number {
  const stmt = db.prepare("SELECT COUNT(*) as total FROM vehicles");
  const row = stmt.get() as unknown as { total: number };
  return row.total;
}

export function getVehicleStats(): VehicleStats {
  const summaryStmt = db.prepare(`
    SELECT
      COUNT(*) as totalVehicles,
      COALESCE(SUM(preis), 0) as totalValue,
      COALESCE(AVG(preis), 0) as averagePrice,
      COALESCE(AVG(kilometerstand), 0) as averageMileage
    FROM vehicles
  `);
  const summary = summaryStmt.get() as unknown as {
    totalVehicles: number;
    totalValue: number;
    averagePrice: number;
    averageMileage: number;
  };

  const manufacturerStmt = db.prepare(`
    SELECT
      hersteller,
      COUNT(*) as count,
      COALESCE(SUM(preis), 0) as totalValue,
      COALESCE(AVG(preis), 0) as averagePrice
    FROM vehicles
    GROUP BY hersteller
    ORDER BY count DESC, hersteller ASC
  `);
  const rows = manufacturerStmt.all() as unknown as ManufacturerStat[];

  const round2 = (value: number): number => Math.round(value * 100) / 100;

  return {
    totalVehicles: summary.totalVehicles,
    totalValue: round2(summary.totalValue),
    averagePrice: round2(summary.averagePrice),
    averageMileage: Math.round(summary.averageMileage),
    byManufacturer: rows.map((row) => ({
      hersteller: row.hersteller,
      count: row.count,
      totalValue: round2(row.totalValue),
      averagePrice: round2(row.averagePrice),
    })),
  };
}
