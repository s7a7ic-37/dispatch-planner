import { fleet } from "./scenario.js";

export const fleetRules = { minCapacity: 1, maxCapacity: 60, lastShiftEnd: 16 * 60, shiftStep: 5 };

export function validFleetLimits({ capacity, shiftStart, shiftEnd }) {
  return Number.isInteger(capacity) && capacity >= fleetRules.minCapacity && capacity <= fleetRules.maxCapacity &&
    Number.isInteger(shiftEnd) && shiftEnd >= shiftStart && shiftEnd <= fleetRules.lastShiftEnd &&
    (shiftEnd - shiftStart) % fleetRules.shiftStep === 0;
}

export function readPlanLink(search) {
  const params = new URLSearchParams(search).getAll("plan");
  if (!params.length) return { limits: fleet, invalid: false };
  if (params.length !== 1 || !/^1(?:\.[1-9]\d{0,2}){4}$/.test(params[0])) return { limits: fleet, invalid: true };

  const values = params[0].split(".").slice(1).map(Number);
  const limits = fleet.map((vehicle, index) => ({
    ...vehicle,
    capacity: values[index * 2],
    shiftEnd: values[index * 2 + 1],
  }));
  const invalid = !limits.every(validFleetLimits);
  return { limits: invalid ? fleet : limits, invalid };
}

export function planParameter(limits) {
  const changed = limits.some((vehicle, index) =>
    vehicle.capacity !== fleet[index].capacity || vehicle.shiftEnd !== fleet[index].shiftEnd);
  return changed ? [1, ...limits.flatMap(vehicle => [vehicle.capacity, vehicle.shiftEnd])].join(".") : "";
}
