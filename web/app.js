import { planDispatch } from "./planner.js";
import { fleet, orders } from "./scenario.js";

const form = document.querySelector("#fleet");
const summary = document.querySelector("#summary");
const schedule = document.querySelector("#schedule");
const unassigned = document.querySelector("#unassigned");
const draft = document.querySelector("#draft");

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
      <input id="${vehicle.id}-capacity" name="${vehicle.id}-capacity" type="number" required min="1" max="60" value="${vehicle.capacity}">
      <label for="${vehicle.id}-end">Shift ends</label>
      <input id="${vehicle.id}-end" name="${vehicle.id}-end" type="time" required min="${clock(vehicle.shiftStart)}" max="16:00" step="300" value="${clock(vehicle.shiftEnd)}">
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

rebuild();
