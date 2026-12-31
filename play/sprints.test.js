import assert from "node:assert/strict";
import { test } from "node:test";
import { afterReception, sprintBudget, sprintLimits } from "./check-sprints.js";
import { strideWindows } from "./stride-windows.js";

test("the high pass ends with a turn the ordinary sprint cannot follow", () => {
  const { rate, snap } = sprintBudget();
  assert.ok(rate > 12.64 && rate < 12.66 && snap === 0.02);
  const sample = sprintLimits(2).conflicts.find((p) =>
    p.id === 9 && p.first === 147 && p.second === 149);
  assert.ok(sample.received && sample.persists);
  assert.ok(sample.change > 4.74 && sample.change < 4.75);
  assert.ok(sample.rounded > 0.96 && sample.rounded < 0.97);
  const air = afterReception();
  assert.deepEqual(air.map((p) => [p.id, p.start, p.end]), [[9, 441, 447]]);
  assert.ok(air[0].rounded > 0.82 && air[0].rounded < 0.83);
});

test("interval scoring separates lineup measurements from interpolated ticks", () => {
  const row = (t, dx) => ({ t, errors: [{ id: 6, dx, dy: 0 }] });
  const ticks = Array.from({ length: 19 }, (_, i) => row(i / 120, i < 7 ? 0 : i / 200));
  const score = { summary: { hz: 120 }, ticks, lineups: [row(0.05, 0), row(0.15, 0.04)] };
  const result = strideWindows(score, 6);
  assert.equal(result.first.start, 0);
  assert.equal(result.first.gap, 0.6);
  assert.ok(Math.abs(result.sampled.gap - 0.4) < 1e-12);
  assert.equal(result.worst, result.rolling);
  assert.equal(result.worst.start, 0.05);
  assert.ok(Math.abs(result.worst.gap - 0.9) < 1e-12);
  assert.throws(() => strideWindows(score, 9), /Missing/);
  assert.throws(() => strideWindows({ ...score, ticks: ticks.slice(1).concat(ticks.at(-1)) }, 6), /Incomplete/);
  const stop = strideWindows({ ...score, ticks: ticks.slice(0, 9), lineups: score.lineups.slice(0, 1) }, 6);
  assert.equal(stop.worst, undefined);
});
