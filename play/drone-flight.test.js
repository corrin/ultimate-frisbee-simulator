import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { csvParse, autoType, least } from "d3";
import drone from "../examples/drone-flights.json" with { type: "json" };
import { predictGame, scoreGame } from "./game-flight.js";
import { models } from "./flight-lab.js";

const reports = csvParse(
  readFileSync("reports/drone-forecasts.csv", "utf8"),
  autoType,
).filter((r) => r.setting === "main");

test("the four drone passes reproduce both original camera errors and estimated depth errors", () => {
  assert.deepEqual(
    drone.map((t) => t.pass),
    [1, 2, 4, 6],
  );
  let count = 0;
  for (const shot of drone) {
    assert.equal(shot.dt, 1 / 30);
    assert.equal(shot.runs.length, 6);
    for (const run of shot.runs) {
      for (const model of ["disc120", "disc240", "TDisc"]) {
        const [row] = reports.filter(
          (r) =>
            r.pass === shot.pass &&
            r.model === model &&
            r.type === run.type &&
            r.fit === run.fit,
        );
        const result = scoreGame(
          predictGame(run, model, shot.start, shot.end, shot.dt, shot.clock),
          shot,
        );
        assert.equal(row.late, result.scored);
        assert.equal(row.early, shot.frames.length - result.scored);
        assert.equal(row.fitRms, run.fitPixels);
        if (row.status === "landed") {
          assert.equal(result.rms, undefined);
          assert.equal(result.pixelRms, undefined);
        } else {
          assert.ok(
            Math.abs(result.pixelRms - row.plateRmsPx) < 1e-6,
            JSON.stringify({
              id: shot.pass,
              model,
              fit: run.fit,
              expected: row.plateRmsPx,
              actual: result.pixelRms,
            }),
          );
          assert.ok(Math.abs(result.rms - row.spaceRms) < 1e-8);
          assert.ok(
            Math.abs(result.rows.at(-1).pixelMiss - row.plateEndPx) < 1e-6,
          );
        }
        count++;
      }
    }
  }
  assert.equal(count, 72);
});

test("a missing drone plate does not become a measurement at the next launch", () => {
  for (const shot of drone) {
    for (const run of shot.slices)
      for (const model of Object.keys(models)) {
        const prediction = predictGame(
          run,
          model,
          shot.start,
          shot.end,
          shot.dt,
          shot.clock,
        );
        const result = scoreGame(prediction, shot);
        const start = shot.cut - shot.start;
        assert.ok(
          result.rows
            .slice(0, start)
            .every((r) => r.pending && !r.pixel && !r.pos),
        );
        assert.ok(result.rows[start].obs.pixel.length() > 0);
        const initial = result.rows[start].pos;
        if (model === "disc120" || model === "disc240")
          assert.deepEqual(initial.toArray(), run.opening.position);
        else
          assert.ok(
            initial.distanceTo(initial.clone().fromArray(run.opening.position)) <
              1e-12,
          );
        for (const gap of result.rows.filter((r) => !r.obs))
          assert.equal(gap.pixelMiss, undefined);
      }
  }
});

test("pass 4 preserves the uneven interval between physical exposures", () => {
  const shot = drone.find((m) => m.pass === 4);
  const { start, end, dt, clock, runs } = shot;
  assert.ok(Math.abs(clock[436 - start] - clock[435 - start] - 3 / 60) < 1e-10);
  assert.ok(Math.abs(clock[437 - start] - clock[436 - start] - 1 / 60) < 1e-10);
  const original = predictGame(runs[0], "disc120", start, end, dt, clock);
  const uniform = predictGame(runs[0], "disc120", start, end, dt);
  assert.ok(
    original[436 - start].pos.distanceTo(uniform[436 - start].pos) > 0.1,
  );
  assert.deepEqual(original.at(-1), uniform.at(-1));
  const broken = clock.slice();
  broken[1] = 0;
  assert.throws(
    () => predictGame(runs[0], "disc120", start, end, dt, broken),
    /clock/,
  );
});

test("image positions cannot change the flight, only its projection error", () => {
  const shot = structuredClone(drone[1]);
  const chosen = least(
    shot.runs.filter((r) => r.fit === "disc120"),
    (r) => r.fitPixels,
  );
  const launch = () =>
    predictGame(chosen, "disc120", shot.start, shot.end, shot.dt, shot.clock);
  const path = launch();
  const one = scoreGame(path, shot);
  shot.plate.at(-1)[0] += 50;
  const two = scoreGame(launch(), shot);
  assert.equal(chosen.type, "backhand");
  assert.deepEqual(path, launch());
  assert.equal(one.rms, two.rms);
  assert.notEqual(one.pixelRms, two.pixelRms);
  shot.image.pop();
  assert.throws(() => scoreGame(path, shot), /calibration/);
});
