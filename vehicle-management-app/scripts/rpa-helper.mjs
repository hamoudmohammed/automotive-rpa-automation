const action = process.argv[2];
const baseUrl = (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");

async function checkHealth() {
  const res = await fetch(`${baseUrl}/api/health`);
  if (!res.ok) {
    throw new Error(`Healthcheck fehlgeschlagen (HTTP ${res.status})`);
  }
  const data = await res.json();
  console.log(
    `AutoManager ist ${data.status} (${baseUrl}) – gespeicherte Fahrzeuge: ${data.vehicleCount}`
  );
}

const SAMPLE_VEHICLES = [
  {
    hersteller: "VW",
    modell: "Golf 8",
    baujahr: 2023,
    kennzeichen: "BO-TM 1001",
    kilometerstand: 18500,
    preis: 25900,
    vin: "WVWZZZCDZPW100001",
  },
  {
    hersteller: "Audi",
    modell: "A3 Sportback",
    baujahr: 2024,
    kennzeichen: "DO-TM 1002",
    kilometerstand: 9200,
    preis: 33400,
    vin: "WAUZZZGY8PA100002",
  },
  {
    hersteller: "BMW",
    modell: "320d Touring",
    baujahr: 2022,
    kennzeichen: "E-TM 1003",
    kilometerstand: 41000,
    preis: 34900,
    vin: "WBA5V51090FH10003",
  },
  {
    hersteller: "Škoda",
    modell: "Octavia Combi",
    baujahr: 2023,
    kennzeichen: "BO-TM 1004",
    kilometerstand: 22300,
    preis: 27800,
    vin: "TMBJJ7NX0PY100004",
  },
  {
    hersteller: "Mercedes-Benz",
    modell: "C 200",
    baujahr: 2024,
    kennzeichen: "D-TM 1005",
    kilometerstand: 11400,
    preis: 42500,
    vin: "W1K2060421F100005",
  },
];

async function resetDatabase() {
  const res = await fetch(`${baseUrl}/api/vehicles`, { method: "DELETE" });
  if (!res.ok) {
    throw new Error(`Reset fehlgeschlagen (HTTP ${res.status})`);
  }
  const data = await res.json();
  console.log(`Datenbank zurückgesetzt (${baseUrl}): ${data.message}`);
}

async function showStats() {
  const res = await fetch(`${baseUrl}/api/vehicles/stats`);
  if (!res.ok) {
    throw new Error(`Statistikabruf fehlgeschlagen (HTTP ${res.status})`);
  }
  const stats = await res.json();
  console.log(`Bestandsstatistiken (${baseUrl}):`);
  console.log(`  Fahrzeuge gesamt : ${stats.totalVehicles}`);
  console.log(`  Gesamtwert       : ${stats.totalValue} €`);
  console.log(`  Ø Preis          : ${stats.averagePrice} €`);
  console.log(`  Ø Kilometerstand : ${stats.averageMileage} km`);
  if (Array.isArray(stats.byManufacturer) && stats.byManufacturer.length > 0) {
    console.log("  Nach Hersteller  :");
    for (const item of stats.byManufacturer) {
      console.log(`    - ${item.hersteller}: ${item.count} (Ø ${item.averagePrice} €)`);
    }
  }
}

async function seedDatabase() {
  const res = await fetch(`${baseUrl}/api/vehicles/bulk`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ vehicles: SAMPLE_VEHICLES }),
  });
  if (!res.ok) {
    throw new Error(`Seed fehlgeschlagen (HTTP ${res.status})`);
  }
  const data = await res.json();
  const { total, created, duplicates, errors } = data.summary;
  console.log(
    `Testdaten geladen (${baseUrl}): ${created}/${total} erstellt, ${duplicates} Duplikate, ${errors} Fehler`
  );
}

async function main() {
  if (action === "health") {
    await checkHealth();
  } else if (action === "reset") {
    await resetDatabase();
  } else if (action === "stats") {
    await showStats();
  } else if (action === "seed") {
    await seedDatabase();
  } else {
    console.error("Verwendung: node scripts/rpa-helper.mjs <health|reset|stats|seed>");
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(`Fehler (${baseUrl}): ${err.message}`);
  console.error("Hinweis: Läuft AutoManager? Starten mit: npm run dev");
  process.exit(1);
});
