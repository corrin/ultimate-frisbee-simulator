import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { csvParse, autoType } from "d3";
import { models, predictThrow, scoreThrow } from "./flight-lab.js";
import data from "../examples/observed-throw.json" with { type: "json" };

const checks = csvParse(
  readFileSync("reports/optitrack.csv", "utf8"),
  autoType,
).filter((r) => r.plate === "markers");
test("the offline viewer reproduces each recorded initial state and all 20 scores", () => {
  assert.equal(data.runs.length, 4);
  assert.equal(checks.length, 20);
  for (const run of data.runs) {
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
      assert.ok(Math.abs(expected.normalRMS - normalRMS) < 1e-7, model);
      assert.ok(Math.abs(expected.worst - worst) < 1e-8, model);
      for (const [i, n] of run.opening.position.entries())
        assert.ok(Math.abs(rows[0].pos.getComponent(i) - n) < 1e-8);
      assert.ok(Math.abs(expected.lastHeight - rows.at(-1).vertical) < 1e-8);
      assert.equal(rows.filter((r) => r.obs).length, 24);
      assert.equal(rows.filter((r) => !r.obs && r.frame > 190).length, 8);
    }
  }
});
test("measurements and stored comparisons cannot steer the game disc", () => {
  const { opening, start } = data.runs[0];
  const path = predictThrow({ opening, start }, "disc120");
  const copy = structuredClone(data);
  copy.measured[0][0] += 1;
  assert.deepEqual(predictThrow(copy.runs[0], "disc120"), path);
  assert.notEqual(scoreThrow(path, copy).rms, scoreThrow(path, data).rms);
  assert.throws(() => scoreThrow(path.slice(0, -1), data), /cover/);
  copy.frames.pop();
  assert.throws(() => scoreThrow(path, copy), /24/);
  assert.throws(() => predictThrow({ opening, start }, "invented"), /Unknown/);
});
