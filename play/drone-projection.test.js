import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { csvParse, autoType } from "d3";
import cases from "../examples/drone-projections.json" with { type: "json" };
import { predictGame, scoreGame } from "./game-flight.js";

const table = csvParse(
  readFileSync("reports/drone-plates.csv", "utf8"),
  autoType,
);
const launch = (m, run, engine) =>
  predictGame(run, engine, m.start, m.end, m.dt, m.clock);

test("both shadow selections reproduce every converged image forecast", () => {
  assert.equal(cases.length, 12);
  let count = 0;
  for (const c of cases) {
    assert.equal(c.measured, undefined);
    assert.equal(c.mask === "none", c.shadow === null);
    assert.deepEqual(c.partial, c.pass === 5 ? [668, 670] : []);
    if (c.mask === "first")
      assert.ok(c.frames.includes(c.shadow) && c.shadow <= c.cut);
    for (const r of c.runs)
      for (const model of ["disc120", "TDisc", "disc240", "gravity"]) {
        const result = scoreGame(launch(c, r, model), c);
        assert.equal(result.rms, undefined);
        assert.equal(result.heightRMS, undefined);
        assert.equal(result.worst, undefined);
        assert.ok(
          result.rows.every(
            (s) =>
              !s.obs?.pos && s.miss === undefined && s.vertical === undefined,
          ),
        );
        if (model === "gravity") continue;
        const row = table.find(
          (t) =>
            t.pass === c.pass &&
            t.mask === c.mask &&
            t.fit === r.fit &&
            t.type === r.type &&
            t.model === model,
        );
        assert.equal(result.scored, row.late);
        assert.equal(r.fitPixels, row.fitRms);
        if (row.status === "complete") {
          assert.ok(Math.abs(result.pixelRms - row.plateRmsPx) < 1e-6);
          assert.ok(Math.abs(result.clearRms - row.clearRmsPx) < 1e-6);
          assert.ok(Math.abs(result.worstPixel - row.worstPx) < 1e-6);
        } else {
          assert.equal(row.status, "landed");
          assert.equal(result.pixelRms, undefined);
          assert.equal(result.clearRms, undefined);
        }
        count++;
      }
  }
  assert.equal(
    count,
    table.filter((r) => r.mask && r.converged === "True").length,
  );
});

test("a field line changes the late image score only", () => {
  const c = structuredClone(
    cases.find((m) => m.pass === 5 && m.mask === "first"),
  );
  const r = c.runs.find((run) => run.fit === "disc120");
  const original = launch(c, r, "disc120");
  const a = scoreGame(original, c);
  c.plate[c.frames.indexOf(668)][0] += 40;
  const b = scoreGame(original, c);
  assert.equal(a.clearRms, b.clearRms);
  assert.notEqual(a.pixelRms, b.pixelRms);
  assert.deepEqual(launch(c, r, "disc120"), original);
  c.measured = c.frames.map(() => [0, 0, 0]);
  assert.throws(() => scoreGame(original, c), /windows/);
});
