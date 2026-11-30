import assert from "node:assert/strict";
import test from "node:test";
import { planParameter, readPlanLink } from "../web/plan-link.js";
import { fleet } from "../web/scenario.js";

test("the plan link round-trips the four fleet limits and omits defaults", () => {
  const limits = [
    { ...fleet[0], capacity: 60, shiftEnd: 960 },
    { ...fleet[1], capacity: 1, shiftEnd: 510 },
  ];
  assert.equal(planParameter(limits), "1.60.960.1.510");
  assert.deepEqual(readPlanLink("?plan=" + planParameter(limits)), { limits, invalid: false });
  assert.deepEqual(readPlanLink("?ref=portfolio"), { limits: fleet, invalid: false });
  assert.equal(planParameter(fleet), "");
});

test("partial, repeated, unsupported, off-step and out-of-range plan links use all defaults", () => {
  for (const search of [
    "?plan=", "?plan=1.22.715.19", "?plan=1.22.715.19.530.5",
    "?plan=2.22.715.19.530", "?plan=1.22.715.19.530&plan=1.22.715.19.530",
    "?plan=1.61.715.19.530", "?plan=1.22.961.19.530", "?plan=1.22.715.19.505",
    "?plan=1.22.715.19.531", "?plan=1.0.715.19.530", "?plan=1.022.715.19.530",
  ]) {
    assert.deepEqual(readPlanLink(search), { limits: fleet, invalid: true }, search);
  }
});
