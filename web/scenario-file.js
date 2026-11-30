import { fleet } from "./scenario.js";
import { validFleetLimits } from "./plan-link.js";

export const maxScenarioBytes = 16 * 1024;
const lastMinute = 24 * 60;
const hasKeys = (value, keys) => value && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const inRange = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

export function readScenarioFile(bytes) {
  if (bytes.byteLength > maxScenarioBytes) throw new Error("Choose a scenario file of 16 KB or less.");
  let scenario;
  try {
    scenario = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new Error("Choose a valid UTF-8 JSON scenario file.");
  }
  if (!hasKeys(scenario, ["version", "fleet", "orders"]) || scenario.version !== 1) {
    throw new Error("Choose a version 1 scenario with fleet and orders.");
  }

  if (!Array.isArray(scenario.fleet) || scenario.fleet.length !== fleet.length ||
      !scenario.fleet.every(vehicle => hasKeys(vehicle, ["id", "capacity", "shiftEnd"]))) {
    throw new Error("Include limits for both sample vans.");
  }
  const limits = fleet.map(vehicle => {
    const saved = scenario.fleet.find(item => item.id === vehicle.id);
    const merged = { ...vehicle, capacity: saved?.capacity, shiftEnd: saved?.shiftEnd };
    if (!validFleetLimits(merged)) throw new Error("Check the ID, capacity and shift end for both vans.");
    return merged;
  });

  const { orders } = scenario;
  if (!Array.isArray(orders) || !inRange(orders.length, 1, 10)) throw new Error("Include one to ten orders.");
  const ids = new Set();
  for (const [index, order] of orders.entries()) {
    if (!hasKeys(order, ["id", "name", "parcels", "minutes", "windowStart", "windowEnd"]) ||
        typeof order.id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9-]{0,23}$/.test(order.id) || ids.has(order.id) ||
        typeof order.name !== "string" || !inRange(order.name.length, 1, 80) || order.name.trim() !== order.name ||
        /[\u0000-\u001f\u007f]/.test(order.name) || !inRange(order.parcels, 1, 1000) ||
        !inRange(order.minutes, 1, lastMinute) || !inRange(order.windowStart, 0, lastMinute - 1) ||
        !inRange(order.windowEnd, order.windowStart + 1, lastMinute)) {
      throw new Error(`Check the fields and unique ID of order ${index + 1}.`);
    }
    ids.add(order.id);
  }
  return { limits, orders };
}

export function scenarioJson(limits, orders) {
  return JSON.stringify({
    version: 1,
    fleet: limits.map(({ id, capacity, shiftEnd }) => ({ id, capacity, shiftEnd })),
    orders,
  }, null, 2) + "\n";
}
