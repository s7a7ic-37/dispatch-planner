import assert from "node:assert/strict";
import test from "node:test";
import { planDispatch } from "../web/planner.js";
import { fleet, orders } from "../web/scenario.js";

const van = { id: "1", capacity: 20, shiftStart: 480, shiftEnd: 720 };
const secondVan = { ...van, id: "2" };
const order = { id: "A", parcels: 20, minutes: 40, windowStart: 480, windowEnd: 520 };

test("capacity is inclusive per trip and greater loads are ruled out", () => {
  const oversized = { ...order, id: "B", parcels: 21 };
  const nextTrip = { ...order, id: "C", windowStart: 520, windowEnd: 560 };
  const result = planDispatch([order, oversized, nextTrip], [van]);
  assert.deepEqual(result.plans[0].trips.map(trip => [trip.order.id, trip.start, trip.end]), [
    ["A", 480, 520], ["C", 520, 560],
  ]);
  assert.equal(result.unassigned[0].order.id, "B");
  assert.match(result.unassigned[0].reason, /largest van holds 20/);
});

test("overlapping trips need separate vans when neither window can move", () => {
  const sameWindow = { ...order, id: "B" };
  const one = planDispatch([order, sameWindow], [van]);
  assert.equal(one.plans[0].trips.length, 1);
  assert.match(one.unassigned[0].reason, /leave another order out/);
  const two = planDispatch([order, sameWindow], [van, secondVan]);
  assert.deepEqual(two.plans.map(plan => plan.trips.length), [1, 1]);
  assert.deepEqual(two.unassigned, []);
});

test("timing reasons distinguish a short delivery window from a short shift", () => {
  const shortWindow = { ...order, minutes: 45 };
  const late = { ...order, id: "B", windowStart: 700, windowEnd: 760 };
  const result = planDispatch([shortWindow, late], [van]);
  assert.deepEqual(result.plans[0].trips, []);
  assert.match(result.unassigned[0].reason, /trip takes 45 minutes.*window is 40/);
  assert.match(result.unassigned[1].reason, /both its shift and the delivery window/);
});

test("equal plans resolve the same way when input order changes", () => {
  const sameWindow = { ...order, id: "B" };
  const regular = planDispatch([order, sameWindow], [van, secondVan]);
  const reversed = planDispatch([sameWindow, order], [secondVan, van]);
  assert.deepEqual(regular, reversed);
  assert.deepEqual(regular.plans.map(plan => plan.trips[0].order.id), ["A", "B"]);
});

test("planning the tighter trip first keeps a flexible trip that greedy input order misses", () => {
  const wideWindow = { ...order, id: "A", minutes: 60, windowEnd: 660 };
  const strictWindow = { ...order, id: "B" };
  const result = planDispatch([wideWindow, strictWindow], [van]);
  assert.deepEqual(result.plans[0].trips.map(trip => [trip.order.id, trip.start, trip.end]), [
    ["B", 480, 520], ["A", 520, 580],
  ]);
});

test("each sample trip stays within capacity, shift and window and gets one assignment", () => {
  const result = planDispatch(orders, fleet);
  const seen = new Set();
  for (const { vehicle, trips } of result.plans) {
    let available = vehicle.shiftStart;
    for (const { order, start, end } of trips) {
      assert.ok(!seen.has(order.id));
      seen.add(order.id);
      assert.ok(order.parcels <= vehicle.capacity);
      assert.ok(start >= Math.max(available, order.windowStart));
      assert.equal(end - start, order.minutes);
      assert.ok(end <= Math.min(vehicle.shiftEnd, order.windowEnd));
      available = end;
    }
  }
  assert.equal(seen.size, 6);
  assert.deepEqual(result.unassigned.map(item => item.order.id), ["DP-207", "DP-208"]);
});
