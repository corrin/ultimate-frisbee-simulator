import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { csvFormat } from "d3";
import { carrySteps, carryTrial, readCarry } from "./check-carry.js";
import { handExit, swingTimes } from "./check-hand-exit.js";
import { pivotFits, pivotReview } from "./check-pivot-throws.js";
import plays from "../reports/carry-orders.json" with { type: "json" };
import pivot from "../examples/pivot-approach.json" with { type: "json" };
import step from "../examples/unsupported-step.json" with { type: "json" };

test("braking and running out of the pivot both displace the disc in one step", () => {
  const readings = carrySteps(plays.at(-1));
  assert.equal(csvFormat(readings),
    readFileSync("reports/carry-step.csv", "utf8").trim().replaceAll("\r\n", "\n"));
  for (const id of [10, 12]) {
    const steps = readings.filter((r) => r.id === id);
    assert.equal(steps.length, 6);
    for (const r of steps) {
      assert.equal(r.blocked, "Review carry transition");
      assert.equal(r.run, id === 10);
      assert.ok(r.disc > 0.18 && r.hand > 0.15 && r.pelvis > 0.05);
    }
    assert.ok(steps.at(-1).runner < 0.0001);
    assert.ok(steps[0].runner > 20 * steps.at(-1).runner);
  }
});

test("a later lock cannot clear the O12 carry or seed a flight", async () => {
  for (const hz of [120, 240]) {
    const trial = await carryTrial(plays.at(-1), hz, "brake1");
    const { history, decisions } = trial.run;
    const end = history.at(-1);
    assert.deepEqual(decisions, []);
    assert.equal(end.support.pivot, "L");
    assert.ok(end.support.left && end.pivot);
    assert.ok(end.carryFault.t < end.t && end.carryFault.gap > 0.18);
    assert.equal(end.blocked, "Review carry transition");
    assert.throws(() => handExit(history.at(-2), end), /Missing supported interval/);
    const check = readCarry(trial, 12, "brake1");
    assert.equal(check.speed, null);
    assert.ok(check.gap > 2 && check.mount > 0);
  }
});

test("O10 keeps the pivot cue until the return pass, including the last exposure", async () => {
  const fit = pivotFits(pivot)[0];
  const plan = structuredClone(pivot);
  const old = plan.orders.find((p) => p.id === step.order.id);
  old.start = step.order.start;
  old.cuts.splice(0, step.order.cuts.length, ...step.order.cuts);
  for (const [hz, tick] of [[120, 14], [240, 27]]) {
    const { run: failed } = await pivotReview(plan, fit)(hz, 0, 0, true);
    assert.equal(failed.history.findIndex((f) => f.carryFault), tick);
    assert.ok(failed.history[tick].carryFault.gap > 0.19);
    assert.equal(failed.history.at(-1).blocked, "Review carry transition");
    const follow = swingTimes(pivot, hz).at(-1);
    const { run } = await pivotReview(pivot, fit)(hz, 0, 0, true, { inspectBody: true, follow });
    assert.equal(run.history.length, 1 + hz * pivot.lead / 10 + follow);
    assert.ok(run.history.every((f) => f.support.pivot === "L" && f.support.left && !f.carryFault));
    assert.ok(run.history.slice(1).every((f) => !f.supportIssue && f.blocked === "Hand through disc"));
    assert.throws(() => handExit(run.history.at(-2), run.history.at(-1)), /supported interval/);
  }
});
