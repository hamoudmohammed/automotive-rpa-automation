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

export type VehicleSortField =
  | "id"
  | "hersteller"
  | "modell"
  | "baujahr"
  | "kilometerstand"
  | "preis";

export type SortOrder = "asc" | "desc";

export interface VehicleQueryOptions {
  q?: string;
  hersteller?: string;
  minPreis?: number;
  maxPreis?: number;
  minBaujahr?: number;
  maxBaujahr?: number;
  sort?: VehicleSortField;
  order?: SortOrder;
}

const SORT_COLUMN_MAP: Record<VehicleSortField, string> = {
  id: "id",
  hersteller: "hersteller",
  modell: "modell",
  baujahr: "baujahr",
  kilometerstand: "kilometerstand",
  preis: "preis",
};

const dbDir = path.resolve(process.cwd(), "database");
const dbPath = process.env.DB_PATH || path.join(dbDir, "automanager.db");
const schemaPath = path.join(dbDir, "schema.sql");

if (dbPath !== ":memory:") {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
}

const db = new DatabaseSync(dbPath);
const schemaSql = fs.readFileSync(schemaPath, "utf-8");
db.exec(schemaSql);

export function getAllVehicles(options: VehicleQueryOptions = {}): Vehicle[] {
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (options.q && options.q.trim().length > 0) {
    const pattern = `%${options.q.trim()}%`;
    conditions.push(`(
      hersteller LIKE ?
      OR modell LIKE ?
      OR kennzeichen LIKE ?
      OR vin LIKE ?
      OR CAST(baujahr AS TEXT) LIKE ?
    )`);
    params.push(pattern, pattern, pattern, pattern, pattern);
  }

  if (options.hersteller && options.hersteller.trim().length > 0) {
    conditions.push("LOWER(hersteller) = LOWER(?)");
    params.push(options.hersteller.trim());
  }

  if (typeof options.minPreis === "number") {
    conditions.push("preis >= ?");
    params.push(options.minPreis);
  }

  if (typeof options.maxPreis === "number") {
    conditions.push("preis <= ?");
    params.push(options.maxPreis);
  }

  if (typeof options.minBaujahr === "number") {
    conditions.push("baujahr >= ?");
    params.push(options.minBaujahr);
  }

  if (typeof options.maxBaujahr === "number") {
    conditions.push("baujahr <= ?");
    params.push(options.maxBaujahr);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const sortColumn = options.sort ? SORT_COLUMN_MAP[options.sort] : "id";
  const sortDirection = options.order === "asc" ? "ASC" : "DESC";
  const orderClause =
    sortColumn === "id"
      ? `ORDER BY id ${sortDirection}`
      : `ORDER BY ${sortColumn} ${sortDirection}, id DESC`;

  const stmt = db.prepare(`
    SELECT id, hersteller, modell, baujahr, kennzeichen, kilometerstand, preis, vin, created_at
    FROM vehicles
    ${whereClause}
    ${orderClause}
  `);
  return stmt.all(...params) as unknown as Vehicle[];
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
