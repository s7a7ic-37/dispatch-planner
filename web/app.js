import { planDispatch } from "./planner.js";
import { fleet, orders } from "./scenario.js";
import { fleetRules, planParameter, readPlanLink } from "./plan-link.js";
import { maxScenarioBytes, readScenarioFile, scenarioJson } from "./scenario-file.js";

const form = document.querySelector("#fleet");
const fleetFields = document.querySelector("#fleet-fields");
const summary = document.querySelector("#summary");
const schedule = document.querySelector("#schedule");
const unassigned = document.querySelector("#unassigned");
const draft = document.querySelector("#draft");
const shareStatus = document.querySelector("#share-status");
const planLink = document.querySelector("#plan-link");
const copyPlan = document.querySelector("#copy-plan");
const scenarioFile = document.querySelector("#scenario-file");
const fileStatus = document.querySelector("#file-status");
let activeOrders = orders;
let applied;
let readVersion = 0;

function clock(minutes) {
  return [Math.floor(minutes / 60), minutes % 60].map(value => String(value).padStart(2, "0")).join(":");
}

function minutesFromClock(value) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function windowText(order) {
  return `${clock(order.windowStart)}–${clock(order.windowEnd)} delivery window`;
}

function escapeText(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

fleetFields.innerHTML = fleet.map(vehicle => `
  <fieldset>
    <legend>${vehicle.name}</legend>
    <p>Shift starts at ${clock(vehicle.shiftStart)}</p>
    <div class="fields">
      <label for="${vehicle.id}-capacity">Capacity <span>(parcels)</span></label>
      <input id="${vehicle.id}-capacity" name="${vehicle.id}-capacity" type="number" required min="${fleetRules.minCapacity}" max="${fleetRules.maxCapacity}" value="${vehicle.capacity}">
      <label for="${vehicle.id}-end">Shift ends</label>
      <input id="${vehicle.id}-end" name="${vehicle.id}-end" type="time" required min="${clock(vehicle.shiftStart)}" max="${clock(fleetRules.lastShiftEnd)}" step="${fleetRules.shiftStep * 60}" value="${clock(vehicle.shiftEnd)}">
    </div>
  </fieldset>`).join("");

function showLimits(limits) {
  for (const vehicle of limits) {
    form.elements.namedItem(`${vehicle.id}-capacity`).value = vehicle.capacity;
    form.elements.namedItem(`${vehicle.id}-end`).value = clock(vehicle.shiftEnd);
  }
}

function readLimits() {
  return fleet.map(vehicle => ({
    ...vehicle,
    capacity: form.elements.namedItem(`${vehicle.id}-capacity`).valueAsNumber,
    shiftEnd: minutesFromClock(form.elements.namedItem(`${vehicle.id}-end`).value),
  }));
}

function hasUnbuiltLimits() {
  return readLimits().some(({ capacity, shiftEnd }, index) =>
    capacity !== applied.limits[index].capacity || shiftEnd !== applied.limits[index].shiftEnd);
}

function rebuild() {
  const limits = readLimits();
  const result = planDispatch(activeOrders, limits);
  applied = { limits, orders: activeOrders };
  const planned = activeOrders.length - result.unassigned.length;
  summary.textContent = `${planned} of ${activeOrders.length} scheduled`;
  draft.textContent = "";
  shareStatus.textContent = "";
  planLink.hidden = true;
  copyPlan.hidden = activeOrders !== orders;

  const url = new URL(location.href);
  const plan = activeOrders === orders ? planParameter(limits) : "";
  const existing = url.searchParams.getAll("plan");
  if (plan && (existing.length !== 1 || existing[0] !== plan)) url.searchParams.set("plan", plan);
  if (!plan && existing.length) url.searchParams.delete("plan");
  if (url.href !== location.href) history.replaceState(history.state, "", url);

  schedule.innerHTML = result.plans.map(({ vehicle, trips }) => `
    <article class="van">
      <div class="van-heading">
        <h3>${vehicle.name}</h3>
        <p>${clock(vehicle.shiftStart)}–${clock(vehicle.shiftEnd)} · ${vehicle.capacity} parcels max</p>
      </div>
      ${trips.length ? `<ol class="trips">${trips.map(({ order, start, end }) => `
        <li data-order="${order.id}">
          <div class="time">${clock(start)}–${clock(end)}</div>
          <div>
            <h4>${escapeText(order.name)}</h4>
            <p>${order.parcels} parcels · ${windowText(order)}</p>
          </div>
        </li>`).join("")}</ol>` : '<p class="empty">No trips scheduled for this van.</p>'}
    </article>`).join("");

  unassigned.hidden = !result.unassigned.length;
  document.querySelector("#unassigned-list").innerHTML = result.unassigned.map(({ order, reason }) => `
    <li data-order="${order.id}">
      <div>
        <h3>${escapeText(order.name)}</h3>
        <p>${order.parcels} parcels · ${windowText(order)}</p>
      </div>
      <p>${reason}</p>
    </li>`).join("");
}

form.addEventListener("submit", event => {
  event.preventDefault();
  readVersion++;
  rebuild();
});
fleetFields.addEventListener("input", () => {
  readVersion++;
  draft.textContent = hasUnbuiltLimits() ? "Build the schedule to apply your changes. Downloads use the last built scenario." : "";
});
document.querySelector("#reset-limits").addEventListener("click", () => {
  readVersion++;
  activeOrders = orders;
  form.reset();
  fileStatus.textContent = "";
  rebuild();
});

copyPlan.addEventListener("click", async () => {
  if (activeOrders !== orders) return;
  const building = applied;
  const current = location.href;
  const share = new URL(location.origin + location.pathname);
  const plan = planParameter(building.limits);
  if (plan) share.searchParams.set("plan", plan);
  try {
    await navigator.clipboard.writeText(share.href);
    if (building === applied && current === location.href) {
      planLink.hidden = true;
      shareStatus.textContent = "Plan link copied.";
    }
  } catch {
    if (building !== applied || current !== location.href) return;
    planLink.value = share.href;
    planLink.hidden = false;
    planLink.focus();
    planLink.select();
    shareStatus.textContent = "Copy the selected plan link.";
  }
});

scenarioFile.addEventListener("change", async () => {
  const version = ++readVersion;
  const file = scenarioFile.files[0];
  scenarioFile.value = "";
  if (!file) return;
  try {
    if (file.size > maxScenarioBytes) throw new Error("Choose a scenario file of 16 KB or less.");
    const bytes = await file.arrayBuffer().catch(() => { throw new Error("Could not read this scenario file."); });
    if (version !== readVersion) return;
    const scenario = readScenarioFile(bytes);
    if (hasUnbuiltLimits() && !window.confirm("Open this file and replace your unbuilt fleet changes?")) {
      fileStatus.textContent = "Kept the current scenario.";
      return;
    }
    activeOrders = scenario.orders;
    showLimits(scenario.limits);
    rebuild();
    fileStatus.textContent = "Scenario opened.";
  } catch (error) {
    if (version === readVersion) fileStatus.textContent = error.message;
  }
});

document.querySelector("#download-scenario").addEventListener("click", () => {
  const file = new Blob([scenarioJson(applied.limits, applied.orders)], { type: "application/json" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(file);
  link.href = url;
  link.download = "dispatch-scenario.json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

const initial = readPlanLink(location.search);
showLimits(initial.limits);
rebuild();
if (initial.invalid) shareStatus.textContent = "This plan link is invalid. Showing the default fleet limits.";
