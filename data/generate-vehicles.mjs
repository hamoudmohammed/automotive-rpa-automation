import ExcelJS from "exceljs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outputPath = path.join(__dirname, "vehicles.xlsx");

const countArgIndex = process.argv.indexOf("--count");
const requestedCount =
  countArgIndex !== -1 && process.argv[countArgIndex + 1]
    ? Number(process.argv[countArgIndex + 1])
    : 10;

const count = Number.isInteger(requestedCount) && requestedCount > 0 ? requestedCount : 10;

const baseVehicles = [
  {
    Hersteller: "Škoda",
    Modell: "Kamiq",
    Baujahr: 2021,
    Kilometer: 65000,
    Preis: 16900,
    VIN: "TMBGK6NW1M3012345",
    Kennzeichen: "BO-TM 1001",
  },
  {
    Hersteller: "VW",
    Modell: "Golf",
    Baujahr: 2023,
    Kilometer: 25000,
    Preis: 24900,
    VIN: "WVWZZZCDZPW100002",
    Kennzeichen: "BO-TM 1002",
  },
  {
    Hersteller: "Audi",
    Modell: "A3",
    Baujahr: 2022,
    Kilometer: 42000,
    Preis: 27900,
    VIN: "WAUZZZGY8NA100003",
    Kennzeichen: "DO-TM 1003",
  },
  {
    Hersteller: "BMW",
    Modell: "320i",
    Baujahr: 2020,
    Kilometer: 85000,
    Preis: 24500,
    VIN: "WBA5R11090F100004",
    Kennzeichen: "E-TM 1004",
  },
  {
    Hersteller: "Seat",
    Modell: "Leon",
    Baujahr: 2024,
    Kilometer: 12000,
    Preis: 28900,
    VIN: "VSSZZZKLZRR100005",
    Kennzeichen: "BO-TM 1005",
  },
  {
    Hersteller: "VW",
    Modell: "Tiguan",
    Baujahr: 2023,
    Kilometer: 18500,
    Preis: 36400,
    VIN: "WVGZZZ5NZPW100006",
    Kennzeichen: "GE-TM 1006",
  },
  {
    Hersteller: "Škoda",
    Modell: "Octavia",
    Baujahr: 2022,
    Kilometer: 39000,
    Preis: 25800,
    VIN: "TMBJG7NX1NY100007",
    Kennzeichen: "HER-TM 1007",
  },
  // Absichtliche Testfälle für Business Exceptions (Validation & Duplicate)
  {
    Hersteller: "VW",
    Modell: "Golf",
    Baujahr: 2023,
    Kilometer: 25000,
    Preis: 24900,
    VIN: "WVWZZZCDZPW100002", // Duplikat-VIN (wie Zeile 2)
    Kennzeichen: "BO-TM 1008",
  },
  {
    Hersteller: "Audi",
    Modell: "Q3",
    Baujahr: 2021,
    Kilometer: 51000,
    Preis: -1500, // Ungültiger Preis
    VIN: "WAUZZZF3XM1100009",
    Kennzeichen: "DO-TM 1009",
  },
  {
    Hersteller: "Cupra",
    Modell: "", // Fehlendes Pflichtfeld (Modell)
    Baujahr: 2024,
    Kilometer: 8000,
    Preis: 34200,
    VIN: "VSSZZZKMZRR100010",
    Kennzeichen: "BO-TM 1010",
  },
];

const catalog = [
  { hersteller: "VW", modelle: ["Golf", "Passat", "Tiguan", "T-Roc", "ID.4", "Polo"], prefix: "WVWZZZ" },
  { hersteller: "Škoda", modelle: ["Octavia", "Kamiq", "Karoq", "Superb", "Fabia"], prefix: "TMBZZZ" },
  { hersteller: "Audi", modelle: ["A3", "A4", "Q3", "Q5", "A6"], prefix: "WAUZZZ" },
  { hersteller: "Seat", modelle: ["Leon", "Ibiza", "Arona", "Ateca"], prefix: "VSSZZZ" },
  { hersteller: "Cupra", modelle: ["Formentor", "Born", "Leon"], prefix: "VSSZZZ" },
  { hersteller: "BMW", modelle: ["320i", "118i", "X1", "X3"], prefix: "WBAZZZ" },
];

const cities = ["BO", "DO", "E", "GE", "HER", "RE", "WIT"];

function generateRows(total) {
  if (total <= baseVehicles.length) {
    return baseVehicles.slice(0, total);
  }

  const rows = [...baseVehicles];

  for (let i = baseVehicles.length + 1; i <= total; i++) {
    const brand = catalog[i % catalog.length];
    const modell = brand.modelle[i % brand.modelle.length];
    const baujahr = 2019 + (i % 7);
    const kilometer = 5000 + ((i * 3750) % 115000);
    const preis = 14900 + ((i * 1350) % 35000);
    const city = cities[i % cities.length];
    const vinSuffix = String(200000 + i).padStart(11, "0");
    let vin = `${brand.prefix}${vinSuffix}`;
    let finalPreis = preis;
    let finalModell = modell;

    // Einige gezielte Fehlerfälle für den 100er-Testlauf einstreuen (~8% Fehlerquote)
    if (i === 25 || i === 60) {
      vin = baseVehicles[0].VIN; // Duplicate VIN
    } else if (i === 40 || i === 75) {
      finalPreis = 0; // Ungültiger Preis
    } else if (i === 50 || i === 88) {
      finalModell = ""; // Fehlendes Pflichtfeld
    } else if (i === 95) {
      vin = "SHORTVIN123"; // Ungültige VIN-Länge
    }

    rows.push({
      Hersteller: brand.hersteller,
      Modell: finalModell,
      Baujahr: baujahr,
      Kilometer: kilometer,
      Preis: finalPreis,
      VIN: vin,
      Kennzeichen: `${city}-TM ${1000 + i}`,
    });
  }

  return rows;
}

async function main() {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Automotive RPA Automation";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Vehicles");

  sheet.columns = [
    { header: "Hersteller", key: "Hersteller", width: 14 },
    { header: "Modell", key: "Modell", width: 14 },
    { header: "Baujahr", key: "Baujahr", width: 10 },
    { header: "Kilometer", key: "Kilometer", width: 12 },
    { header: "Preis", key: "Preis", width: 12 },
    { header: "VIN", key: "VIN", width: 22 },
    { header: "Kennzeichen", key: "Kennzeichen", width: 15 },
    { header: "Status", key: "Status", width: 18 },
    { header: "ErrorMessage", key: "ErrorMessage", width: 32 },
    { header: "ProcessedAt", key: "ProcessedAt", width: 22 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0F3D6E" },
  };
  headerRow.alignment = { vertical: "middle", horizontal: "left" };

  const rows = generateRows(count);
  for (const row of rows) {
    sheet.addRow({
      ...row,
      Status: "",
      ErrorMessage: "",
      ProcessedAt: "",
    });
  }

  await workbook.xlsx.writeFile(outputPath);
  console.log(`Erfolgreich erzeugt: ${outputPath} (${rows.length} Fahrzeuge)`);
}

main().catch((err) => {
  console.error("Fehler beim Erzeugen der Excel-Datei:", err);
  process.exit(1);
});
