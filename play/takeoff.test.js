import assert from "node:assert/strict";
import { test } from "node:test";
import { checkTakeoff } from "./check-takeoff.js";
import { receiverOnly } from "./rehearse.js";
import { surfacePlan, sweepTable } from "./sweep-records.js";

const cases = sweepTable("reports/catch-takeoff.csv");

test("O9's entry phases keep the two displaced plants separate from the shin turns", () => {
  assert.equal(cases.length, 524);
  const runs = new Map(cases.map((r) => [[r.source, r.hz, r.ticks, r.animator].join("/"), r]));
  assert.equal(runs.size, cases.length);
  const stops = [];
  for (const source of ["pincer", "pincer-feet"]) for (const hz of [120, 240]) {
    for (let ticks = 180; ticks <= 243; ticks++) {
      const entry = (name) => runs.get([source, hz, ticks, name].join("/"));
      const prior = entry("watchBody");
      const current = entry("takeoff");
      assert.match(prior.turnJoint, /^shin_[LR]$/);
      assert.ok(prior.shinAngle > Math.PI / 2);
      assert.equal(current.turnJoint, null);
      assert.ok(current.shinAngle < Math.PI / 2 && current.footAngle < Math.PI / 2);
      assert.ok(current.low > 0);
      assert.equal(current.stop, prior.stop);
      if (current.stop === "Planted foot moved") {
        assert.ok(current.foot > 0.28 && current.footTick === Math.round(current.through * hz));
        stops.push([source, hz, ticks]);
      } else assert.ok(current.foot < 0.25);
      if (ticks === 180) for (const name of ["two", "fabrik", "ccd"]) {
        const other = entry(name);
        assert.equal(other.stop, current.stop);
        assert.equal(other.turnJoint, null);
        assert.ok(other.shinAngle < Math.PI / 2);
      }
    }
  }
  assert.deepEqual(stops, [["pincer", 240, 188], ["pincer", 240, 189]]);
});

test("O9 stops at the first shin turn before the 74 cm jump in the comparison film", async () => {
  const plan = surfacePlan("pincer");
  plan.catchRun = "watchBody";
  plan.orders.find((p) => p.id === 9).runInTicks = 180;
  const trial = await receiverOnly(plan, { hz: 240 });
  assert.equal(trial.shift.kind, "Joint turn needs review");
  assert.equal(trial.shift.joint, "shin_R");
  assert.equal(trial.shift.t, 9 / 240);
  assert.equal(trial.history.length, 10);
  assert.equal(trial.touch, undefined);
  for (const key of ["watchBody", "takeoff"]) {
    const result = await checkTakeoff("pincer", 240, key, 180);
    const saved = cases.find((r) => r.source === "pincer" && r.hz === 240 && r.animator === key && r.ticks === 180);
    for (const [name, value] of Object.entries(result)) assert.equal(saved[name], value ?? null, name);
    if (key === "watchBody") {
      assert.equal(result.footTick, 296);
      assert.ok(result.foot > 0.74 && result.low < -0.16);
    } else {
      assert.ok(result.foot < 0.065 && result.low > 0.067);
      assert.equal(result.technique, "sky");
      assert.equal(result.hands, "both");
    }
  }
});
