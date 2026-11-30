function fit(order, vehicle, available = vehicle.shiftStart) {
  if (order.parcels > vehicle.capacity) return null;
  const start = Math.max(available, order.windowStart);
  const end = start + order.minutes;
  if (end > Math.min(vehicle.shiftEnd, order.windowEnd)) return null;
  return { order, start, end };
}

function vehicleSchedules(orders, vehicle) {
  const schedules = Array(1 << orders.length);
  schedules[0] = [];
  for (let mask = 0; mask < schedules.length; mask++) {
    const trips = schedules[mask];
    if (!trips) continue;

    for (const [index, order] of orders.entries()) {
      const bit = 1 << index;
      if (mask & bit) continue;
      const trip = fit(order, vehicle, trips.at(-1)?.end ?? vehicle.shiftStart);
      if (!trip) continue;

      // An earlier return leaves at least as much time for every remaining trip.
      const previous = schedules[mask | bit];
      if (!previous || trip.end < previous.at(-1).end) schedules[mask | bit] = [...trips, trip];
    }
  }
  return schedules;
}

function unassignedReason(order, vehicles) {
  if (!vehicles.length) return "There are no vehicles available.";
  const capable = vehicles.filter(vehicle => vehicle.capacity >= order.parcels);
  if (!capable.length) {
    const largest = Math.max(...vehicles.map(vehicle => vehicle.capacity));
    return `This order has ${order.parcels} parcels. The largest van holds ${largest}.`;
  }
  if (order.minutes > order.windowEnd - order.windowStart) {
    return `The trip takes ${order.minutes} minutes. Its delivery window is ${order.windowEnd - order.windowStart} minutes.`;
  }
  if (!capable.some(vehicle => fit(order, vehicle))) {
    return "No van with enough capacity can finish the trip within both its shift and the delivery window.";
  }
  return "This trip fits on its own. Adding it would leave another order out under the current limits.";
}

export function planDispatch(inputOrders, inputVehicles) {
  // shortcut: exact subset search is for up to ten orders; use a routing solver for a full depot.
  if (inputOrders.length > 10) throw new RangeError("Plan at most ten orders at a time.");
  const byId = (left, right) => left.id.localeCompare(right.id, "en");
  const orders = [...inputOrders].sort(byId);
  const vehicles = [...inputVehicles].sort(byId);

  let combinations = new Map([[0, []]]);
  for (const vehicle of vehicles) {
    const schedules = vehicleSchedules(orders, vehicle);
    const next = new Map();
    for (const [used, plans] of combinations) {
      for (const [mask, trips] of schedules.entries()) {
        if (!trips || (used & mask)) continue;
        const assigned = used | mask;
        if (!next.has(assigned)) next.set(assigned, [...plans, { vehicle, trips }]);
      }
    }
    combinations = next;
  }

  let assigned = 0;
  let count = -1;
  let plans = [];
  for (const [mask, candidate] of combinations) {
    const tripCount = candidate.reduce((total, plan) => total + plan.trips.length, 0);
    if (tripCount <= count) continue;
    assigned = mask;
    count = tripCount;
    plans = candidate;
  }

  const unassigned = orders.flatMap((order, index) => assigned & (1 << index)
    ? []
    : [{ order, reason: unassignedReason(order, vehicles) }]);
  return { plans, unassigned };
}
