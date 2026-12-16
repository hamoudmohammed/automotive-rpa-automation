import assert from "node:assert/strict";
import { spawn, ChildProcess } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { after, before, describe, it } from "node:test";

const appDir = process.cwd();
let serverProcess: ChildProcess;
let baseUrl = "";

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const address = srv.address();
      if (!address || typeof address === "string") {
        reject(new Error("Could not determine free port"));
        return;
      }
      const { port } = address;
      srv.close(() => resolve(port));
    });
    srv.on("error", reject);
  });
}

async function waitForHealth(url: string, timeoutMs = 10000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return;
    } catch {
      // Server not ready yet
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Server did not become healthy within ${timeoutMs}ms`);
}

describe("AutoManager API integration tests", () => {
  before(async () => {
    const port = await getFreePort();
    baseUrl = `http://127.0.0.1:${port}`;

    const tsxCli = path.join(appDir, "node_modules", "tsx", "dist", "cli.mjs");
    serverProcess = spawn(process.execPath, [tsxCli, "backend/server.ts"], {
      cwd: appDir,
      env: {
        ...process.env,
        PORT: String(port),
        DB_PATH: ":memory:",
      },
      stdio: "pipe",
    });

    await waitForHealth(baseUrl);
  });

  after(() => {
    if (serverProcess && !serverProcess.killed) {
      serverProcess.kill();
    }
  });

  it("GET /api/health returns online status", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { status: string; service: string; vehicleCount: number };
    assert.equal(body.status, "online");
    assert.equal(body.service, "AutoManager");
    assert.equal(body.vehicleCount, 0);
  });

  it("POST /api/vehicles creates a valid vehicle and rejects duplicate VIN", async () => {
    const payload = {
      hersteller: "VW",
      modell: "Golf",
      baujahr: 2023,
      kennzeichen: "BO-TM 2024",
      kilometerstand: 25000,
      preis: 24900,
      vin: "WVWZZZCDZPW123456",
    };

    const createRes = await fetch(`${baseUrl}/api/vehicles`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as { code: string; vehicle: { id: number; vin: string } };
    assert.equal(created.code, "CREATED");
    assert.equal(created.vehicle.vin, payload.vin);

    const dupRes = await fetch(`${baseUrl}/api/vehicles`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    assert.equal(dupRes.status, 409);
    const dupBody = (await dupRes.json()) as { code: string };
    assert.equal(dupBody.code, "DUPLICATE_VIN");
  });

  it("POST /api/vehicles returns 400 on invalid vehicle data", async () => {
    const res = await fetch(`${baseUrl}/api/vehicles`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        hersteller: "Audi",
        modell: "",
        baujahr: 1970,
        kennzeichen: "DO-TM 9999",
        kilometerstand: -50,
        preis: 0,
        vin: "SHORTVIN",
      }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { code: string; errors: string[] };
    assert.equal(body.code, "VALIDATION_ERROR");
    assert.ok(body.errors.length >= 4);
  });

  it("GET /api/vehicles supports search and DELETE endpoints remove vehicles", async () => {
    const searchRes = await fetch(`${baseUrl}/api/vehicles?q=Golf`);
    assert.equal(searchRes.status, 200);
    const searchBody = (await searchRes.json()) as { count: number; vehicles: Array<{ id: number }> };
    assert.equal(searchBody.count, 1);

    const vehicleId = searchBody.vehicles[0].id;
    const delOne = await fetch(`${baseUrl}/api/vehicles/${vehicleId}`, { method: "DELETE" });
    assert.equal(delOne.status, 200);

    const delMissing = await fetch(`${baseUrl}/api/vehicles/${vehicleId}`, { method: "DELETE" });
    assert.equal(delMissing.status, 404);

    const delAll = await fetch(`${baseUrl}/api/vehicles`, { method: "DELETE" });
    assert.equal(delAll.status, 200);
    const delAllBody = (await delAll.json()) as { code: string; removed: number };
    assert.equal(delAllBody.code, "CLEARED");
    assert.equal(delAllBody.removed, 0);
  });

  it("GET /api/vehicles/stats returns empty and populated inventory metrics", async () => {
    const emptyRes = await fetch(`${baseUrl}/api/vehicles/stats`);
    assert.equal(emptyRes.status, 200);
    const emptyStats = (await emptyRes.json()) as {
      totalVehicles: number;
      totalValue: number;
      averagePrice: number;
      averageMileage: number;
      byManufacturer: Array<{ hersteller: string; count: number; totalValue: number; averagePrice: number }>;
    };
    assert.equal(emptyStats.totalVehicles, 0);
    assert.equal(emptyStats.totalValue, 0);
    assert.equal(emptyStats.averagePrice, 0);
    assert.equal(emptyStats.averageMileage, 0);
    assert.deepEqual(emptyStats.byManufacturer, []);

    const sampleVehicles = [
      {
        hersteller: "VW",
        modell: "Golf",
        baujahr: 2023,
        kennzeichen: "BO-TM 3001",
        kilometerstand: 20000,
        preis: 25000,
        vin: "WVWZZZCDZPW300001",
      },
      {
        hersteller: "VW",
        modell: "Tiguan",
        baujahr: 2024,
        kennzeichen: "BO-TM 3002",
        kilometerstand: 10000,
        preis: 35000,
        vin: "WVGZZZ5NZPW300002",
      },
      {
        hersteller: "Audi",
        modell: "A3",
        baujahr: 2022,
        kennzeichen: "DO-TM 3003",
        kilometerstand: 30000,
        preis: 30000,
        vin: "WAUZZZGY8NA300003",
      },
    ];

    for (const vehicle of sampleVehicles) {
      const res = await fetch(`${baseUrl}/api/vehicles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(vehicle),
      });
      assert.equal(res.status, 201);
    }

    const statsRes = await fetch(`${baseUrl}/api/vehicles/stats`);
    assert.equal(statsRes.status, 200);
    const stats = (await statsRes.json()) as {
      totalVehicles: number;
      totalValue: number;
      averagePrice: number;
      averageMileage: number;
      byManufacturer: Array<{ hersteller: string; count: number; totalValue: number; averagePrice: number }>;
    };

    assert.equal(stats.totalVehicles, 3);
    assert.equal(stats.totalValue, 90000);
    assert.equal(stats.averagePrice, 30000);
    assert.equal(stats.averageMileage, 20000);
    assert.equal(stats.byManufacturer.length, 2);
    assert.deepEqual(stats.byManufacturer[0], {
      hersteller: "VW",
      count: 2,
      totalValue: 60000,
      averagePrice: 30000,
    });
    assert.deepEqual(stats.byManufacturer[1], {
      hersteller: "Audi",
      count: 1,
      totalValue: 30000,
      averagePrice: 30000,
    });
  });

  it("PUT /api/vehicles/:id updates a vehicle and enforces validation and VIN uniqueness", async () => {
    const listRes = await fetch(`${baseUrl}/api/vehicles`);
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      vehicles: Array<{
        id: number;
        hersteller: string;
        modell: string;
        baujahr: number;
        kennzeichen: string;
        kilometerstand: number;
        preis: number;
        vin: string;
      }>;
    };
    const [first, second] = listBody.vehicles;
    assert.ok(first && second);

    // Valid update keeping the same VIN
    const updateRes = await fetch(`${baseUrl}/api/vehicles/${first.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        hersteller: first.hersteller,
        modell: first.modell,
        baujahr: first.baujahr,
        kennzeichen: "BO-TM 9999",
        kilometerstand: first.kilometerstand + 1500,
        preis: first.preis - 500,
        vin: first.vin,
      }),
    });
    assert.equal(updateRes.status, 200);
    const updatedBody = (await updateRes.json()) as {
      code: string;
      vehicle: { id: number; kennzeichen: string; kilometerstand: number; preis: number };
    };
    assert.equal(updatedBody.code, "UPDATED");
    assert.equal(updatedBody.vehicle.kennzeichen, "BO-TM 9999");
    assert.equal(updatedBody.vehicle.kilometerstand, first.kilometerstand + 1500);
    assert.equal(updatedBody.vehicle.preis, first.preis - 500);

    // Reject duplicate VIN belonging to another vehicle
    const dupRes = await fetch(`${baseUrl}/api/vehicles/${first.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        hersteller: first.hersteller,
        modell: first.modell,
        baujahr: first.baujahr,
        kennzeichen: first.kennzeichen,
        kilometerstand: first.kilometerstand,
        preis: first.preis,
        vin: second.vin,
      }),
    });
    assert.equal(dupRes.status, 409);
    const dupBody = (await dupRes.json()) as { code: string };
    assert.equal(dupBody.code, "DUPLICATE_VIN");

    // Reject invalid payload
    const invalidRes = await fetch(`${baseUrl}/api/vehicles/${first.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        hersteller: "",
        modell: "Golf",
        baujahr: 2023,
        kennzeichen: "BO-TM 9999",
        kilometerstand: 1000,
        preis: -10,
        vin: "BAD",
      }),
    });
    assert.equal(invalidRes.status, 400);
    const invalidBody = (await invalidRes.json()) as { code: string };
    assert.equal(invalidBody.code, "VALIDATION_ERROR");

    // Reject invalid ID and non-existent ID
    const badIdRes = await fetch(`${baseUrl}/api/vehicles/abc`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(first),
    });
    assert.equal(badIdRes.status, 400);

    const missingRes = await fetch(`${baseUrl}/api/vehicles/99999`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(first),
    });
    assert.equal(missingRes.status, 404);

    // Cleanup
    const cleanupRes = await fetch(`${baseUrl}/api/vehicles`, { method: "DELETE" });
    assert.equal(cleanupRes.status, 200);
  });

  it("GET /api/vehicles/:id returns a vehicle and handles invalid or missing IDs", async () => {
    const payload = {
      hersteller: "BMW",
      modell: "320d",
      baujahr: 2023,
      kennzeichen: "E-TM 4001",
      kilometerstand: 18500,
      preis: 38900,
      vin: "WBA5V51090FH40001",
    };

    const createRes = await fetch(`${baseUrl}/api/vehicles`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as { vehicle: { id: number; vin: string } };

    // Fetch existing vehicle by ID
    const getRes = await fetch(`${baseUrl}/api/vehicles/${created.vehicle.id}`);
    assert.equal(getRes.status, 200);
    const getBody = (await getRes.json()) as {
      vehicle: { id: number; hersteller: string; modell: string; vin: string };
    };
    assert.equal(getBody.vehicle.id, created.vehicle.id);
    assert.equal(getBody.vehicle.hersteller, payload.hersteller);
    assert.equal(getBody.vehicle.modell, payload.modell);
    assert.equal(getBody.vehicle.vin, payload.vin);

    // Invalid ID format
    const invalidRes = await fetch(`${baseUrl}/api/vehicles/not-a-number`);
    assert.equal(invalidRes.status, 400);
    const invalidBody = (await invalidRes.json()) as { code: string };
    assert.equal(invalidBody.code, "INVALID_ID");

    // Non-positive ID
    const zeroRes = await fetch(`${baseUrl}/api/vehicles/0`);
    assert.equal(zeroRes.status, 400);
    const zeroBody = (await zeroRes.json()) as { code: string };
    assert.equal(zeroBody.code, "INVALID_ID");

    // Non-existent ID
    const missingRes = await fetch(`${baseUrl}/api/vehicles/99999`);
    assert.equal(missingRes.status, 404);
    const missingBody = (await missingRes.json()) as { code: string };
    assert.equal(missingBody.code, "NOT_FOUND");

    // Cleanup
    const cleanupRes = await fetch(`${baseUrl}/api/vehicles`, { method: "DELETE" });
    assert.equal(cleanupRes.status, 200);
  });

  it("GET /api/vehicles supports filtering, sorting, and query validation", async () => {
    const sampleVehicles = [
      {
        hersteller: "VW",
        modell: "Golf",
        baujahr: 2021,
        kennzeichen: "BO-TM 5001",
        kilometerstand: 45000,
        preis: 21000,
        vin: "WVWZZZCDZPW500001",
      },
      {
        hersteller: "VW",
        modell: "Tiguan",
        baujahr: 2024,
        kennzeichen: "BO-TM 5002",
        kilometerstand: 8000,
        preis: 36000,
        vin: "WVGZZZ5NZPW500002",
      },
      {
        hersteller: "Audi",
        modell: "A3",
        baujahr: 2023,
        kennzeichen: "DO-TM 5003",
        kilometerstand: 22000,
        preis: 29500,
        vin: "WAUZZZGY8NA500003",
      },
      {
        hersteller: "BMW",
        modell: "320d",
        baujahr: 2022,
        kennzeichen: "E-TM 5004",
        kilometerstand: 31000,
        preis: 33000,
        vin: "WBA5V51090FH50004",
      },
    ];

    for (const vehicle of sampleVehicles) {
      const res = await fetch(`${baseUrl}/api/vehicles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(vehicle),
      });
      assert.equal(res.status, 201);
    }

    // Filter by manufacturer (case-insensitive)
    const byHerstellerRes = await fetch(`${baseUrl}/api/vehicles?hersteller=vw`);
    assert.equal(byHerstellerRes.status, 200);
    const byHerstellerBody = (await byHerstellerRes.json()) as {
      count: number;
      vehicles: Array<{ hersteller: string; modell: string }>;
    };
    assert.equal(byHerstellerBody.count, 2);
    assert.ok(byHerstellerBody.vehicles.every((v) => v.hersteller === "VW"));

    // Filter by price range
    const byPriceRes = await fetch(`${baseUrl}/api/vehicles?minPreis=25000&maxPreis=34000`);
    assert.equal(byPriceRes.status, 200);
    const byPriceBody = (await byPriceRes.json()) as {
      count: number;
      vehicles: Array<{ modell: string; preis: number }>;
    };
    assert.equal(byPriceBody.count, 2);
    assert.ok(byPriceBody.vehicles.every((v) => v.preis >= 25000 && v.preis <= 34000));

    // Filter by year range
    const byYearRes = await fetch(`${baseUrl}/api/vehicles?minBaujahr=2023&maxBaujahr=2024`);
    assert.equal(byYearRes.status, 200);
    const byYearBody = (await byYearRes.json()) as {
      count: number;
      vehicles: Array<{ baujahr: number }>;
    };
    assert.equal(byYearBody.count, 2);
    assert.ok(byYearBody.vehicles.every((v) => v.baujahr >= 2023 && v.baujahr <= 2024));

    // Sort by price ascending
    const sortAscRes = await fetch(`${baseUrl}/api/vehicles?sort=preis&order=asc`);
    assert.equal(sortAscRes.status, 200);
    const sortAscBody = (await sortAscRes.json()) as { vehicles: Array<{ preis: number }> };
    assert.deepEqual(
      sortAscBody.vehicles.map((v) => v.preis),
      [21000, 29500, 33000, 36000]
    );

    // Sort by price descending
    const sortDescRes = await fetch(`${baseUrl}/api/vehicles?sort=preis&order=desc`);
    assert.equal(sortDescRes.status, 200);
    const sortDescBody = (await sortDescRes.json()) as { vehicles: Array<{ preis: number }> };
    assert.deepEqual(
      sortDescBody.vehicles.map((v) => v.preis),
      [36000, 33000, 29500, 21000]
    );

    // Combined filter + sort
    const combinedRes = await fetch(`${baseUrl}/api/vehicles?hersteller=VW&sort=baujahr&order=asc`);
    assert.equal(combinedRes.status, 200);
    const combinedBody = (await combinedRes.json()) as { vehicles: Array<{ modell: string; baujahr: number }> };
    assert.deepEqual(
      combinedBody.vehicles.map((v) => v.modell),
      ["Golf", "Tiguan"]
    );

    // Invalid query parameters return 400 INVALID_QUERY
    const invalidQueries = [
      "sort=invalidField",
      "order=up",
      "minPreis=abc",
      "minPreis=40000&maxPreis=20000",
      "minBaujahr=2025&maxBaujahr=2020",
    ];
    for (const qs of invalidQueries) {
      const badRes = await fetch(`${baseUrl}/api/vehicles?${qs}`);
      assert.equal(badRes.status, 400, `Expected 400 for query: ${qs}`);
      const badBody = (await badRes.json()) as { code: string };
      assert.equal(badBody.code, "INVALID_QUERY");
    }

    // Cleanup
    const cleanupRes = await fetch(`${baseUrl}/api/vehicles`, { method: "DELETE" });
    assert.equal(cleanupRes.status, 200);
  });

  it("GET /api/vehicles/export returns CSV data and supports filtering and sorting", async () => {
    const sampleVehicles = [
      {
        hersteller: "VW",
        modell: "Golf, Style",
        baujahr: 2023,
        kennzeichen: "BO-TM 6001",
        kilometerstand: 15000,
        preis: 26500,
        vin: "WVWZZZCDZPW600001",
      },
      {
        hersteller: "Audi",
        modell: "A4",
        baujahr: 2024,
        kennzeichen: "DO-TM 6002",
        kilometerstand: 9000,
        preis: 42000,
        vin: "WAUZZZF40PA600002",
      },
    ];

    for (const vehicle of sampleVehicles) {
      const res = await fetch(`${baseUrl}/api/vehicles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(vehicle),
      });
      assert.equal(res.status, 201);
    }

    const csvRes = await fetch(`${baseUrl}/api/vehicles/export?sort=preis&order=asc`);
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers.get("content-type") || "", /text\/csv/i);
    assert.match(csvRes.headers.get("content-disposition") || "", /vehicles\.csv/i);

    const csvText = await csvRes.text();
    const lines = csvText.trim().split("\n");
    assert.equal(lines.length, 3);
    assert.equal(lines[0], "id,hersteller,modell,baujahr,kennzeichen,kilometerstand,preis,vin,created_at");
    assert.ok(lines[1].includes('"Golf, Style"'));
    assert.ok(lines[2].includes("WAUZZZF40PA600002"));

    const filteredCsvRes = await fetch(`${baseUrl}/api/vehicles/export?hersteller=Audi`);
    assert.equal(filteredCsvRes.status, 200);
    const filteredLines = (await filteredCsvRes.text()).trim().split("\n");
    assert.equal(filteredLines.length, 2);
    assert.ok(filteredLines[1].includes("Audi"));

    const badExportRes = await fetch(`${baseUrl}/api/vehicles/export?sort=invalid`);
    assert.equal(badExportRes.status, 400);

    const cleanupRes = await fetch(`${baseUrl}/api/vehicles`, { method: "DELETE" });
    assert.equal(cleanupRes.status, 200);
  });

  it("POST /api/vehicles/bulk imports valid vehicles and reports duplicates and errors", async () => {
    // Reject empty or invalid bulk payload
    const emptyRes = await fetch(`${baseUrl}/api/vehicles/bulk`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vehicles: [] }),
    });
    assert.equal(emptyRes.status, 400);
    const emptyBody = (await emptyRes.json()) as { code: string };
    assert.equal(emptyBody.code, "INVALID_PAYLOAD");

    const batch = {
      vehicles: [
        {
          hersteller: "VW",
          modell: "Passat",
          baujahr: 2023,
          kennzeichen: "BO-TM 7001",
          kilometerstand: 19000,
          preis: 31500,
          vin: "WVWZZZ3CZPW700001",
        },
        {
          hersteller: "Škoda",
          modell: "Octavia",
          baujahr: 2024,
          kennzeichen: "E-TM 7002",
          kilometerstand: 5000,
          preis: 29900,
          vin: "TMBJJ7NX0PY700002",
        },
        {
          // Duplicate VIN within the same batch
          hersteller: "VW",
          modell: "Passat",
          baujahr: 2023,
          kennzeichen: "BO-TM 7003",
          kilometerstand: 19000,
          preis: 31500,
          vin: "WVWZZZ3CZPW700001",
        },
        {
          // Invalid payload
          hersteller: "",
          modell: "Broken",
          baujahr: 1900,
          kennzeichen: "",
          kilometerstand: -10,
          preis: 0,
          vin: "INVALID",
        },
      ],
    };

    const bulkRes = await fetch(`${baseUrl}/api/vehicles/bulk`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(batch),
    });
    assert.equal(bulkRes.status, 200);
    const bulkBody = (await bulkRes.json()) as {
      code: string;
      summary: { total: number; created: number; duplicates: number; errors: number };
      results: Array<{ index: number; status: string }>;
    };
    assert.equal(bulkBody.code, "BULK_PROCESSED");
    assert.deepEqual(bulkBody.summary, {
      total: 4,
      created: 2,
      duplicates: 1,
      errors: 1,
    });
    assert.deepEqual(
      bulkBody.results.map((r) => r.status),
      ["created", "created", "duplicate", "validation_error"]
    );

    const cleanupRes = await fetch(`${baseUrl}/api/vehicles`, { method: "DELETE" });
    assert.equal(cleanupRes.status, 200);
  });

  it("GET /api/vehicles/vin/:vin looks up a vehicle case-insensitively and validates VIN", async () => {
    const payload = {
      hersteller: "Mercedes-Benz",
      modell: "C 200",
      baujahr: 2024,
      kennzeichen: "D-TM 8001",
      kilometerstand: 12000,
      preis: 41900,
      vin: "W1K2060421F800001",
    };

    const createRes = await fetch(`${baseUrl}/api/vehicles`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as { vehicle: { id: number; vin: string } };

    // Exact uppercase VIN lookup
    const exactRes = await fetch(`${baseUrl}/api/vehicles/vin/${payload.vin}`);
    assert.equal(exactRes.status, 200);
    const exactBody = (await exactRes.json()) as {
      vehicle: { id: number; hersteller: string; modell: string; vin: string };
    };
    assert.equal(exactBody.vehicle.id, created.vehicle.id);
    assert.equal(exactBody.vehicle.hersteller, payload.hersteller);
    assert.equal(exactBody.vehicle.vin, payload.vin);

    // Case-insensitive lowercase VIN lookup
    const lowerRes = await fetch(`${baseUrl}/api/vehicles/vin/${payload.vin.toLowerCase()}`);
    assert.equal(lowerRes.status, 200);
    const lowerBody = (await lowerRes.json()) as { vehicle: { id: number; vin: string } };
    assert.equal(lowerBody.vehicle.id, created.vehicle.id);
    assert.equal(lowerBody.vehicle.vin, payload.vin);

    // Invalid VIN format
    const invalidRes = await fetch(`${baseUrl}/api/vehicles/vin/SHORTVIN`);
    assert.equal(invalidRes.status, 400);
    const invalidBody = (await invalidRes.json()) as { code: string };
    assert.equal(invalidBody.code, "INVALID_VIN");

    // Valid format but non-existent VIN
    const missingRes = await fetch(`${baseUrl}/api/vehicles/vin/WVWZZZCDZPW999999`);
    assert.equal(missingRes.status, 404);
    const missingBody = (await missingRes.json()) as { code: string };
    assert.equal(missingBody.code, "NOT_FOUND");

    const cleanupRes = await fetch(`${baseUrl}/api/vehicles`, { method: "DELETE" });
    assert.equal(cleanupRes.status, 200);
  });
});
