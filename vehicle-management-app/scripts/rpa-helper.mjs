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

async function resetDatabase() {
  const res = await fetch(`${baseUrl}/api/vehicles`, { method: "DELETE" });
  if (!res.ok) {
    throw new Error(`Reset fehlgeschlagen (HTTP ${res.status})`);
  }
  const data = await res.json();
  console.log(`Datenbank zurückgesetzt (${baseUrl}): ${data.message}`);
}

async function main() {
  if (action === "health") {
    await checkHealth();
  } else if (action === "reset") {
    await resetDatabase();
  } else {
    console.error("Verwendung: node scripts/rpa-helper.mjs <health|reset>");
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(`Fehler (${baseUrl}): ${err.message}`);
  console.error("Hinweis: Läuft AutoManager? Starten mit: npm run dev");
  process.exit(1);
});
