import { planDispatch } from "./planner.js";
import { fleet, orders } from "./scenario.js";
import { fleetRules, planParameter, readPlanLink } from "./plan-link.js";

const form = document.querySelector("#fleet");
const summary = document.querySelector("#summary");
const schedule = document.querySelector("#schedule");
const unassigned = document.querySelector("#unassigned");
const draft = document.querySelector("#draft");
const shareStatus = document.querySelector("#share-status");
const planLink = document.querySelector("#plan-link");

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

document.querySelector("#fleet-fields").innerHTML = fleet.map(vehicle => `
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

function rebuild() {
  const limits = fleet.map(vehicle => ({
    ...vehicle,
    capacity: form.elements.namedItem(`${vehicle.id}-capacity`).valueAsNumber,
    shiftEnd: minutesFromClock(form.elements.namedItem(`${vehicle.id}-end`).value),
  }));
  const result = planDispatch(orders, limits);
  const planned = orders.length - result.unassigned.length;
  summary.textContent = `${planned} of ${orders.length} scheduled`;
  draft.textContent = "";
  shareStatus.textContent = "";
  planLink.hidden = true;

  const url = new URL(location.href);
  const plan = planParameter(limits);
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
            <h4>${order.name}</h4>
            <p>${order.parcels} parcels · ${windowText(order)}</p>
          </div>
        </li>`).join("")}</ol>` : '<p class="empty">No trips scheduled for this van.</p>'}
    </article>`).join("");

  unassigned.hidden = !result.unassigned.length;
  document.querySelector("#unassigned-list").innerHTML = result.unassigned.map(({ order, reason }) => `
    <li data-order="${order.id}">
      <div>
        <h3>${order.name}</h3>
        <p>${order.parcels} parcels · ${windowText(order)}</p>
      </div>
      <p>${reason}</p>
    </li>`).join("");
}

form.addEventListener("submit", event => {
  event.preventDefault();
  rebuild();
});
form.addEventListener("input", () => {
  draft.textContent = "Build the schedule to apply your changes.";
});
document.querySelector("#reset-limits").addEventListener("click", () => {
  form.reset();
  rebuild();
});

document.querySelector("#copy-plan").addEventListener("click", async () => {
  const current = location.href;
  const share = new URL(location.origin + location.pathname);
  const plan = planParameter(readPlanLink(location.search).limits);
  if (plan) share.searchParams.set("plan", plan);
  try {
    await navigator.clipboard.writeText(share.href);
    if (current === location.href) {
      planLink.hidden = true;
      shareStatus.textContent = "Plan link copied.";
    }
  } catch {
    if (current !== location.href) return;
    planLink.value = share.href;
    planLink.hidden = false;
    planLink.focus();
    planLink.select();
    shareStatus.textContent = "Copy the selected plan link.";
  }
});

const initial = readPlanLink(location.search);
for (const vehicle of initial.limits) {
  form.elements.namedItem(`${vehicle.id}-capacity`).value = vehicle.capacity;
  form.elements.namedItem(`${vehicle.id}-end`).value = clock(vehicle.shiftEnd);
}
rebuild();
if (initial.invalid) shareStatus.textContent = "This plan link is invalid. Showing the default fleet limits.";
