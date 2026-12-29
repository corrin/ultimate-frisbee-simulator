import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { csvParse, autoType } from "d3";
import { models, predictThrow, scoreThrow } from "./flight-lab.js";
import { measuredFlight } from "./observed-flight.js";
import data from "../examples/observed-throw.json" with { type: "json" };

const checks = csvParse(
  readFileSync("reports/optitrack.csv", "utf8"),
  autoType,
).filter((r) => r.plate === "markers");
test("the last exposure before turf contact stays visible at both physics rates", () => {
  const opening = {
    position: [10, 0.03, 20],
    velocity: [7, -5, 0],
    orient: [-Math.SQRT1_2, 0, 0, Math.SQRT1_2],
    omega: [0, 0, -28],
  };
  for (const dt of [1 / 120, 1 / 240]) {
    const { ground, samples } = measuredFlight(
      opening,
      [0, 0.003, 0.004, 0.02],
      dt,
    );
    assert.equal(ground, 0.004);
    assert.ok(samples[1][1] > 0.013);
    assert.deepEqual(samples.slice(2), [null, null]);
    const short = measuredFlight(opening, [0, 0.003], dt);
    assert.equal(short.ground, null);
    assert.deepEqual(samples.slice(0, 2), short.samples);
    assert.throws(() => measuredFlight(opening, [0.002, 0.001], dt), /clock/);
  }
});

test("changing the number of intermediate sightings cannot change the predicted pose", () => {
  const { opening } = data.runs[0];
  const last = 0.307;
  const dense = measuredFlight(opening, [0, 0.001, 0.003, 0.102, last]);
  const sparse = measuredFlight(opening, [0, last]);
  assert.deepEqual(dense.samples.at(-1), sparse.samples.at(-1));
});
test("the offline viewer keeps only the predictions that pass the heading test", () => {
  assert.equal(data.runs.length, 4);
  assert.equal(checks.length, 20);
  for (const run of data.runs) {
    assert.equal(run.samples.FrisPy, undefined);
    assert.throws(() => predictThrow(run, "FrisPy"), /Unknown/);
    for (const model of Object.keys(models)) {
      const expected = checks.find(
        (r) =>
          r.start === run.start &&
          r.degree === run.degree &&
          r.engine === model,
      );
      const path = predictThrow(run, model);
      const { rows, rms, normalRMS, worst } = scoreThrow(path, data);
      assert.equal(rows.length, 203 - run.start);
      assert.ok(
        Math.abs(expected.rms - rms) < 1e-8,
        `${model} ${rms} vs ${expected.rms}`,
      );
      if (model === "gravity") {
        assert.equal(normalRMS, undefined);
        assert.ok(rows.every((r) => r.tilt === undefined));
      } else assert.ok(Math.abs(expected.normalRMS - normalRMS) < 1e-7, model);
      assert.ok(Math.abs(expected.worst - worst) < 1e-8, model);
      for (const [i, n] of run.opening.position.entries())
        assert.ok(Math.abs(rows[0].pos.getComponent(i) - n) < 1e-8);
      assert.ok(Math.abs(expected.lastHeight - rows.at(-1).vertical) < 1e-8);
      assert.equal(rows.filter((r) => r.obs).length, 24);
      assert.equal(rows.filter((r) => !r.obs && r.frame > 190).length, 8);
    }
  }
});
test("assumptions about the disc centre change the launch and scoring locations together", () => {
  const trials = csvParse(
    readFileSync("reports/marker-origin.csv", "utf8"),
    autoType,
  ).filter((r) => r.plate === "markers");
  assert.equal(trials.length, 48);
  for (const row of trials) {
    const reference = row.centre === "reported" ? data : data[row.centre];
    const run = reference.runs.find(
      (r) => r.start === row.start && r.degree === row.degree,
    );
    const expected = data.runs.find(
      (r) => r.start === row.start && r.degree === row.degree,
    );
    assert.deepEqual(run.opening.orient, expected.opening.orient);
    assert.deepEqual(run.opening.omega, expected.opening.omega);
    assert.deepEqual(run.opening.velocity, [row.vx, row.vy, row.vz]);
    const path = predictThrow(run, row.engine);
    const score = scoreThrow(path, reference);
    assert.ok(Math.abs(score.rms - row.rms) < 1e-8);
    assert.ok(Math.abs(score.worst - row.worst) < 1e-8);
    assert.ok(Math.abs(score.rows.at(-1).vertical - row.lastHeight) < 1e-8);
    if (reference !== data) {
      assert.notDeepEqual(run.opening.velocity, expected.opening.velocity);
      assert.notEqual(scoreThrow(path, data).rms, score.rms);
      for (const [i, frame] of reference.measured.entries()) {
        assert.ok(
          Math.abs(
            Math.hypot(
              ...frame.slice(0, 3).map((v, j) => v - data.measured[i][j]),
            ) - data.offsetMetres,
          ) < 1e-10,
        );
      }
    }
  }
});
test("the isolated pose changes scoring only and agrees with the 25-sample check", () => {
  const trials = csvParse(
    readFileSync("reports/marker-check.csv", "utf8"),
    autoType,
  ).filter((r) => r.plate === "markers");
  assert.equal(trials.length, 48);
  for (const row of trials) {
    const capture = row.centre === "reported" ? data : data[row.centre];
    const run = capture.runs.find(
      (r) => r.start === row.start && r.degree === row.degree,
    );
    const path = predictThrow(run, row.engine);
    const original = scoreThrow(path, capture);
    const result = scoreThrow(path, capture, true);
    const isolated = result.rows.find((s) => s.frame === 197);
    assert.equal(result.rows.filter((s) => s.obs).length, 25);
    assert.equal(
      result.rows.filter((s) => s.obs && s.frame !== 197).length,
      24,
    );
    assert.ok(Math.abs(isolated.miss - row.miss197) < 1e-8);
    assert.ok(Math.abs(isolated.vertical - row.height197) < 1e-8);
    assert.ok(Math.abs(result.rms - row.extraRMS) < 1e-8);
    assert.ok(Math.abs(result.worst - row.extraWorst) < 1e-8);
    if (row.engine === "gravity") assert.equal(isolated.tilt, undefined);
    else {
      assert.ok(Math.abs(isolated.tilt - row.tilt197) < 1e-7);
      assert.ok(Math.abs(result.normalRMS - row.extraNormal) < 1e-7);
    }
    assert.deepEqual(
      result.rows.filter((s) => s.frame !== 197),
      original.rows.filter((s) => s.frame !== 197),
    );
    assert.deepEqual(scoreThrow(path, capture), original);
  }
});
test("measurements and stored comparisons cannot steer the game disc", () => {
  const { opening, start } = data.runs[0];
  const path = predictThrow({ opening, start }, "disc120");
  const copy = structuredClone(data);
  delete copy.check197;
  assert.throws(() => scoreThrow(path, copy, true), /pose/);
  assert.throws(
    () =>
      scoreThrow(
        path.filter((s) => s.frame !== 197),
        data,
        true,
      ),
    /cover/,
  );
  copy.measured[0][0] += 1;
  assert.deepEqual(predictThrow(copy.runs[0], "disc120"), path);
  assert.notEqual(scoreThrow(path, copy).rms, scoreThrow(path, data).rms);
  assert.throws(() => scoreThrow(path.slice(0, -1), data), /cover/);
  copy.frames.pop();
  assert.throws(() => scoreThrow(path, copy), /24/);
  assert.throws(() => predictThrow({ opening, start }, "invented"), /Unknown/);
});
