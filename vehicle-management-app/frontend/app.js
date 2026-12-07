const tabCreate = document.getElementById("tab-create");
const tabList = document.getElementById("tab-list");
const viewCreate = document.getElementById("view-create");
const viewList = document.getElementById("view-list");

const form = document.getElementById("vehicle-form");
const btnReset = document.getElementById("btn-reset-form");
const statusBanner = document.getElementById("status-banner");
const vehicleCountEl = document.getElementById("vehicle-count");

const searchInput = document.getElementById("search-input");
const btnClearAll = document.getElementById("btn-clear-all");
const tbody = document.getElementById("vehicles-tbody");

function showBanner(type, message) {
  statusBanner.textContent = message;
  statusBanner.className = `status-banner ${type}`;
  statusBanner.dataset.status = type;
}

function hideBanner() {
  statusBanner.textContent = "";
  statusBanner.className = "status-banner hidden";
  delete statusBanner.dataset.status;
}

function switchTab(target) {
  if (target === "create") {
    tabCreate.classList.add("active");
    tabList.classList.remove("active");
    viewCreate.classList.remove("hidden");
    viewList.classList.add("hidden");
  } else {
    tabList.classList.add("active");
    tabCreate.classList.remove("active");
    viewList.classList.remove("hidden");
    viewCreate.classList.add("hidden");
    loadVehicles(searchInput.value);
  }
}

function formatNumber(value) {
  return new Intl.NumberFormat("de-DE").format(value);
}

function formatCurrency(value) {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(value);
}

async function refreshCount() {
  try {
    const res = await fetch("/api/health");
    if (!res.ok) return;
    const data = await res.json();
    vehicleCountEl.textContent = String(data.vehicleCount ?? 0);
  } catch {
    // Ignore transient errors during startup
  }
}

async function loadVehicles(query = "") {
  const url = query.trim()
    ? `/api/vehicles?q=${encodeURIComponent(query.trim())}`
    : "/api/vehicles";

  try {
    const res = await fetch(url);
    const data = await res.json();
    const vehicles = data.vehicles || [];

    if (!query.trim()) {
      vehicleCountEl.textContent = String(vehicles.length);
    }

    if (vehicles.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" class="empty-state">Keine Fahrzeuge gefunden.</td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = vehicles
      .map(
        (v) => `
        <tr>
          <td>${escapeHtml(v.hersteller)}</td>
          <td>${escapeHtml(v.modell)}</td>
          <td>${v.baujahr}</td>
          <td>${escapeHtml(v.kennzeichen)}</td>
          <td>${formatNumber(v.kilometerstand)} km</td>
          <td>${formatCurrency(v.preis)}</td>
          <td class="vin-cell">${escapeHtml(v.vin)}</td>
          <td>
            <button
              type="button"
              class="btn btn-danger-outline btn-sm"
              data-delete-id="${v.id}"
            >
              Löschen
            </button>
          </td>
        </tr>
      `
      )
      .join("");
  } catch {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" class="empty-state">Fehler beim Laden der Fahrzeuge.</td>
      </tr>
    `;
  }
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  hideBanner();

  const payload = {
    hersteller: document.getElementById("input-hersteller").value.trim(),
    modell: document.getElementById("input-modell").value.trim(),
    baujahr: Number(document.getElementById("input-baujahr").value),
    kennzeichen: document.getElementById("input-kennzeichen").value.trim(),
    kilometerstand: Number(document.getElementById("input-kilometerstand").value),
    preis: Number(document.getElementById("input-preis").value),
    vin: document.getElementById("input-vin").value.trim().toUpperCase(),
  };

  try {
    const res = await fetch("/api/vehicles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await res.json();

    if (res.status === 201) {
      showBanner("success", data.message || "Fahrzeug erfolgreich gespeichert.");
      form.reset();
      await refreshCount();
    } else if (res.status === 409) {
      showBanner("duplicate", data.message || "Duplicate VIN: Fahrzeug existiert bereits.");
    } else {
      showBanner("error", data.message || "Validierungsfehler bei den Fahrzeugdaten.");
    }
  } catch {
    showBanner("error", "Systemfehler: Server nicht erreichbar.");
  }
});

btnReset.addEventListener("click", () => {
  form.reset();
  hideBanner();
});

tabCreate.addEventListener("click", () => switchTab("create"));
tabList.addEventListener("click", () => switchTab("list"));

searchInput.addEventListener("input", () => {
  loadVehicles(searchInput.value);
});

tbody.addEventListener("click", async (event) => {
  const btn = event.target.closest("button[data-delete-id]");
  if (!btn) return;

  const id = btn.getAttribute("data-delete-id");
  await fetch(`/api/vehicles/${id}`, { method: "DELETE" });
  await loadVehicles(searchInput.value);
  await refreshCount();
});

btnClearAll.addEventListener("click", async () => {
  if (!confirm("Möchten Sie wirklich alle gespeicherten Fahrzeuge löschen?")) {
    return;
  }
  await fetch("/api/vehicles", { method: "DELETE" });
  await loadVehicles("");
  await refreshCount();
});

refreshCount();
