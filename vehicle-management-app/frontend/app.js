const tabCreate = document.getElementById("tab-create");
const tabList = document.getElementById("tab-list");
const viewCreate = document.getElementById("view-create");
const viewList = document.getElementById("view-list");

const form = document.getElementById("vehicle-form");
const formHeading = document.getElementById("form-heading");
const formBreadcrumb = document.getElementById("form-breadcrumb");
const btnSave = document.getElementById("btn-save-vehicle");
const btnReset = document.getElementById("btn-reset-form");
const btnCancelEdit = document.getElementById("btn-cancel-edit");
const statusBanner = document.getElementById("status-banner");
const vehicleCountEl = document.getElementById("vehicle-count");

const searchInput = document.getElementById("search-input");
const sortSelect = document.getElementById("sort-select");
const btnExportCsv = document.getElementById("btn-export-csv");
const btnClearAll = document.getElementById("btn-clear-all");
const tbody = document.getElementById("vehicles-tbody");

const statTotalVehiclesEl = document.getElementById("stat-total-vehicles");
const statTotalValueEl = document.getElementById("stat-total-value");
const statAveragePriceEl = document.getElementById("stat-average-price");
const statAverageMileageEl = document.getElementById("stat-average-mileage");
const statsManufacturersEl = document.getElementById("stats-manufacturers");

let editingVehicleId = null;
let selectedManufacturer = "";

function enterEditMode(vehicle) {
  editingVehicleId = vehicle.id;
  document.getElementById("input-hersteller").value = vehicle.hersteller;
  document.getElementById("input-modell").value = vehicle.modell;
  document.getElementById("input-baujahr").value = vehicle.baujahr;
  document.getElementById("input-kennzeichen").value = vehicle.kennzeichen;
  document.getElementById("input-kilometerstand").value = vehicle.kilometerstand;
  document.getElementById("input-preis").value = vehicle.preis;
  document.getElementById("input-vin").value = vehicle.vin;

  formBreadcrumb.textContent = "Fahrzeugverwaltung / Fahrzeug bearbeiten";
  formHeading.textContent = `Fahrzeug bearbeiten (#${vehicle.id})`;
  btnSave.textContent = "Änderungen speichern";
  btnCancelEdit.classList.remove("hidden");
  hideBanner();
  switchTab("create");
}

function exitEditMode() {
  editingVehicleId = null;
  form.reset();
  formBreadcrumb.textContent = "Fahrzeugverwaltung / Neues Fahrzeug";
  formHeading.textContent = "Fahrzeug erfassen";
  btnSave.textContent = "Fahrzeug speichern";
  btnCancelEdit.classList.add("hidden");
}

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
    loadStats();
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

async function loadStats() {
  try {
    const res = await fetch("/api/vehicles/stats");
    if (!res.ok) return;
    const stats = await res.json();

    statTotalVehiclesEl.textContent = formatNumber(stats.totalVehicles ?? 0);
    statTotalValueEl.textContent = formatCurrency(stats.totalValue ?? 0);
    statAveragePriceEl.textContent = formatCurrency(stats.averagePrice ?? 0);
    statAverageMileageEl.textContent = `${formatNumber(stats.averageMileage ?? 0)} km`;

    const manufacturers = Array.isArray(stats.byManufacturer) ? stats.byManufacturer : [];
    if (
      selectedManufacturer &&
      !manufacturers.some((m) => m.hersteller.toLowerCase() === selectedManufacturer.toLowerCase())
    ) {
      selectedManufacturer = "";
    }

    if (manufacturers.length === 0) {
      statsManufacturersEl.innerHTML = "";
      statsManufacturersEl.classList.add("hidden");
    } else {
      const allChipActive = selectedManufacturer === "" ? " active" : "";
      const allChip = `<button type="button" class="manufacturer-chip${allChipActive}" data-manufacturer="" data-testid="chip-manufacturer-all">Alle (${formatNumber(stats.totalVehicles ?? 0)})</button>`;
      const chips = manufacturers
        .map((item) => {
          const isActive =
            selectedManufacturer.toLowerCase() === item.hersteller.toLowerCase() ? " active" : "";
          return `<button type="button" class="manufacturer-chip${isActive}" data-manufacturer="${escapeHtml(item.hersteller)}" data-testid="chip-manufacturer-${escapeHtml(item.hersteller)}">${escapeHtml(item.hersteller)}: ${formatNumber(item.count)}</button>`;
        })
        .join("");
      statsManufacturersEl.innerHTML = allChip + chips;
      statsManufacturersEl.classList.remove("hidden");
    }
  } catch {
    // Ignore transient errors
  }
}

function buildVehicleQueryParams(query = searchInput.value) {
  const params = new URLSearchParams();
  if (query.trim()) {
    params.set("q", query.trim());
  }
  if (selectedManufacturer) {
    params.set("hersteller", selectedManufacturer);
  }
  if (sortSelect && sortSelect.value) {
    const [sort, order] = sortSelect.value.split(":");
    if (sort) params.set("sort", sort);
    if (order) params.set("order", order);
  }
  return params;
}

async function loadVehicles(query = searchInput.value) {
  const params = buildVehicleQueryParams(query);
  const qs = params.toString();
  const url = qs ? `/api/vehicles?${qs}` : "/api/vehicles";

  try {
    const res = await fetch(url);
    const data = await res.json();
    const vehicles = data.vehicles || [];

    if (!query.trim() && !selectedManufacturer) {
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
            <div class="action-buttons">
              <button
                type="button"
                class="btn btn-primary-outline btn-sm"
                data-edit-id="${v.id}"
                data-testid="btn-edit-vehicle-${v.id}"
              >
                Bearbeiten
              </button>
              <button
                type="button"
                class="btn btn-danger-outline btn-sm"
                data-delete-id="${v.id}"
                data-testid="btn-delete-vehicle-${v.id}"
              >
                Löschen
              </button>
            </div>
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

  const isEditing = editingVehicleId !== null;
  const endpoint = isEditing ? `/api/vehicles/${editingVehicleId}` : "/api/vehicles";
  const method = isEditing ? "PUT" : "POST";

  try {
    const res = await fetch(endpoint, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await res.json();

    if (res.status === 201 || (isEditing && res.ok)) {
      const fallbackMessage = isEditing
        ? "Fahrzeug erfolgreich aktualisiert."
        : "Fahrzeug erfolgreich gespeichert.";
      showBanner("success", data.message || fallbackMessage);
      exitEditMode();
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

btnCancelEdit.addEventListener("click", () => {
  exitEditMode();
  hideBanner();
});

tabCreate.addEventListener("click", () => switchTab("create"));
tabList.addEventListener("click", () => switchTab("list"));

searchInput.addEventListener("input", () => {
  loadVehicles(searchInput.value);
});

sortSelect.addEventListener("change", () => {
  loadVehicles(searchInput.value);
});

btnExportCsv.addEventListener("click", () => {
  const qs = buildVehicleQueryParams(searchInput.value).toString();
  window.location.href = qs ? `/api/vehicles/export?${qs}` : "/api/vehicles/export";
});

statsManufacturersEl.addEventListener("click", (event) => {
  const chip = event.target.closest("button[data-manufacturer]");
  if (!chip) return;
  const manufacturer = chip.getAttribute("data-manufacturer") || "";
  selectedManufacturer =
    selectedManufacturer.toLowerCase() === manufacturer.toLowerCase() && manufacturer !== ""
      ? ""
      : manufacturer;

  statsManufacturersEl.querySelectorAll("button[data-manufacturer]").forEach((btn) => {
    const val = btn.getAttribute("data-manufacturer") || "";
    const isActive =
      (selectedManufacturer === "" && val === "") ||
      (selectedManufacturer !== "" && val.toLowerCase() === selectedManufacturer.toLowerCase());
    btn.classList.toggle("active", isActive);
  });

  loadVehicles(searchInput.value);
});

tbody.addEventListener("click", async (event) => {
  const editBtn = event.target.closest("button[data-edit-id]");
  if (editBtn) {
    const id = editBtn.getAttribute("data-edit-id");
    try {
      const res = await fetch(`/api/vehicles/${id}`);
      if (!res.ok) {
        switchTab("create");
        showBanner("error", "Fahrzeug konnte zum Bearbeiten nicht geladen werden.");
        return;
      }
      const data = await res.json();
      if (data.vehicle) {
        enterEditMode(data.vehicle);
      }
    } catch {
      switchTab("create");
      showBanner("error", "Systemfehler: Server nicht erreichbar.");
    }
    return;
  }

  const deleteBtn = event.target.closest("button[data-delete-id]");
  if (!deleteBtn) return;

  const id = Number(deleteBtn.getAttribute("data-delete-id"));
  await fetch(`/api/vehicles/${id}`, { method: "DELETE" });
  if (editingVehicleId === id) {
    exitEditMode();
  }
  await loadVehicles(searchInput.value);
  await loadStats();
  await refreshCount();
});

btnClearAll.addEventListener("click", async () => {
  if (!confirm("Möchten Sie wirklich alle gespeicherten Fahrzeuge löschen?")) {
    return;
  }
  await fetch("/api/vehicles", { method: "DELETE" });
  selectedManufacturer = "";
  exitEditMode();
  await loadVehicles("");
  await loadStats();
  await refreshCount();
});

refreshCount();
