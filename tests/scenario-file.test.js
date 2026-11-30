import assert from "node:assert/strict";
import test from "node:test";
import { fleet, orders } from "../web/scenario.js";
import { maxScenarioBytes, readScenarioFile, scenarioJson } from "../web/scenario-file.js";

const sample = scenarioJson(fleet, orders);
const encode = value => Buffer.from(JSON.stringify(value));

test("scenario files round-trip the same limits and orders, including impossible jobs", () => {
  const parsed = readScenarioFile(Buffer.from("\uFEFF" + sample));
  assert.deepEqual(parsed, { limits: fleet, orders });
  assert.equal(scenarioJson(parsed.limits, parsed.orders), sample);
  const reversed = JSON.parse(sample);
  reversed.fleet.reverse();
  assert.deepEqual(readScenarioFile(encode(reversed)), { limits: fleet, orders });
});

test("scenario imports require valid bounded UTF-8 JSON", () => {
  assert.throws(() => readScenarioFile(new Uint8Array(maxScenarioBytes + 1)), /16 KB/);
  const invalidEncoding = Buffer.from(sample);
  invalidEncoding[10] = 0xff;
  for (const bytes of [Buffer.from("{"), invalidEncoding]) assert.throws(() => readScenarioFile(bytes), /UTF-8 JSON/);
});

test("bad fields, limits, counts and duplicate IDs reject the whole scenario", () => {
  for (const invalidate of [
    data => { data.version = 2; },
    data => { data.extra = "unknown"; },
    data => { data.fleet[1].id = data.fleet[0].id; },
    data => { data.fleet[0].capacity = 61; },
    data => { data.fleet[0].shiftEnd = 481; },
    data => { data.orders = []; },
    data => { data.orders = Array(11).fill(data.orders[0]); },
    data => { data.orders[7].id = data.orders[0].id; },
    data => { data.orders[7].name = "x".repeat(81); },
    data => { data.orders[7].id = "<bad>"; },
    data => { data.orders[7].parcels = 1001; },
    data => { delete data.orders[7].minutes; },
    data => { data.orders[7].windowEnd = data.orders[7].windowStart; },
  ]) {
    const data = JSON.parse(sample);
    invalidate(data);
    assert.throws(() => readScenarioFile(encode(data)));
  }
});
