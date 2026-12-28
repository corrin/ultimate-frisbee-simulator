import { test } from "node:test";
import assert from "node:assert/strict";
import { squareTrials } from "./square.js";
import { standing } from "./disc.js";
import { passage } from "./recording.js";
import { run } from "./run.js";
import { score } from "./score.js";
import play from "../examples/lane.json" with { type: "json" };

test("the U9 trial retains both locked commands across a complete native stride", () => {
  const { trials } = squareTrials();
  assert.equal(trials.length, 92);
  assert.equal(trials[0].entry, 381);
  assert.ok(trials[0].samples[0].contact);
  assert.equal(
    trials.filter((r) => r.entryPlant.displacement !== null).length,
    24,
  );
  for (const { samples, entryPlant } of trials) {
    assert.equal(samples.length, 56);
    assert.deepEqual(
      samples.map((p) => p.decision),
      samples.map((p) => Number(p.tick >= 144)),
    );
    assert.ok(Math.hypot(samples[0].vx - 2.88, samples[0].vy + 0.88) < 1e-8);
    assert.equal(entryPlant.foot, "L");
    assert.ok(entryPlant.hard && entryPlant.contact);
    for (const [i, p] of samples.entries()) {
      const q = trials[0].samples[i];
      assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 1e-8);
    }
  }
});

test("O2's supported foot shift is retained even when the reach time matches", () => {
  const reference = passage(play);
  const result = run(reference[0], play, standing);
  const grade = score(reference, result);
  assert.ok(grade.consistent && grade.flagged);
  assert.equal(grade.shiftedPlants.length, 1);
  const [plant] = grade.shiftedPlants;
  assert.equal(plant.id, 2);
  assert.equal(plant.foot, plant.previous);
  assert.ok(plant.shift > 0.19 && plant.shift < 0.2);
  assert.ok(plant.t < result.event.t);
});

test("combined U9 uses the same 92 starts and both orders without repairing support", () => {
  const lane = squareTrials();
  const combined = squareTrials("combined");
  assert.deepEqual(combined.play, lane.play);
  assert.equal(combined.dt, lane.dt);
  assert.equal(combined.trials.length, 92);
  for (const [i, run] of combined.trials.entries()) {
    const control = lane.trials[i];
    assert.equal(run.entry, control.entry);
    assert.deepEqual(run.samples[0], control.samples[0]);
    assert.deepEqual(
      run.samples.map((p) => [p.tick, p.decision]),
      control.samples.map((p) => [p.tick, p.decision]),
    );
    assert.notEqual(run.samples[12].x, control.samples[12].x);
  }
  assert.equal(
    combined.trials.filter((t) => t.entryPlant.displacement > 0).length,
    24,
  );
  assert.throws(() => squareTrials("invalid"), /Unknown U9/);
});
test("heading requests keep normal U9 steps and expose motion during no-contact ticks", () => {
  const lane = squareTrials();
  const heading = squareTrials("heading");
  assert.equal(heading.trials.length, 92);
  for (const [i, run] of heading.trials.entries()) {
    const control = lane.trials[i];
    assert.equal(run.entry, control.entry);
    assert.deepEqual(run.samples[0], control.samples[0]);
    assert.deepEqual(
      run.samples.map((s) => s.decision),
      control.samples.map((s) => s.decision),
    );
    assert.ok([9, 10].includes(run.plants.length));
    assert.equal(run.maxShift, 0);
    assert.ok(run.maxUnsupportedChange > 0);
    assert.ok(
      run.plants.every(
        (p, j) => !p.hard && (!j || p.foot !== run.plants[j - 1].foot),
      ),
    );
  }
});

test("arrival braking keeps the U9 run-in and instruction clock intact", () => {
  const baseline = squareTrials("heading").trials;
  const challenger = squareTrials("settle").trials;
  assert.equal(challenger.length, baseline.length);
  for (const [i, r] of challenger.entries()) {
    const a = baseline[i];
    assert.equal(a.entry, r.entry);
    assert.deepEqual(r.samples[0], a.samples[0]);
    assert.deepEqual(
      r.samples.map((p) => p.decision),
      a.samples.map((p) => p.decision),
    );
    assert.ok(
      r.samples.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)),
    );
  }
});
