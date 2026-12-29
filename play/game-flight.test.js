import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { csvParse, autoType } from "d3";
import matches from "../examples/game-flights.json" with { type: "json" };
import { predictGame, scoreGame } from "./game-flight.js";
import { models } from "./flight-lab.js";

const cases = [
  [5, 1, 6, 10, 23, 30],
  [5, 2, 10, 6, 7, 5],
  [5, 4, 10, 6, 8, 11],
  [2, 4, 12, 9, 17, 13],
];

const predict = (m, run = m.runs[0], engine = "disc120") =>
  predictGame(run, engine, m.start, m.end, m.dt);

test("the four game throws reproduce all 160 forecasts, including early ground", () => {
  assert.equal(matches.length, cases.length);
  const read = (name) =>
    csvParse(readFileSync("reports/" + name + ".csv", "utf8"), autoType).filter(
      (r) =>
        r.calibration === "both" &&
        r.lens === "fixed" &&
        r.spin > 0.9 &&
        r.fitEngine !== "FrisPy" &&
        r.engine !== "FrisPy",
    );
  const open = read("clip5-refits"),
    free = read("return-speeds"),
    others = read("return-forecasts");
  let n = 0;
  for (const [clip, number, thrower, receiver, fit, score] of cases) {
    const m = matches.find((m) => m.clip === clip && m.pass === number);
    assert.deepEqual([m.thrower, m.receiver], [thrower, receiver]);
    assert.equal(m.frames.length, fit + score);
    assert.equal(m.frames[fit - 1], m.cut);
    assert.equal(!!m.free, number !== 1);
    for (const source of m.free ? [m, m.free] : [m]) {
      const rows =
        number === 1
          ? open
          : (source === m ? others : free).filter(
              (r) => r.clip === clip && r.pass === number,
            );
      assert.equal(rows.length, source.runs.length * 4);
      assert.ok(
        source.runs.every((r) => r.fit !== "FrisPy" && !r.samples.FrisPy),
      );
      for (const run of source.runs)
        for (const engine of Object.keys(models)) {
          const expected = rows.filter(
            (r) =>
              r.fitEngine === run.fit &&
              r.type === run.type &&
              r.engine === engine,
          );
          assert.equal(expected.length, 1);
          const row = expected[0];
          assert.equal(run.converged, row.success === "True");
          assert.equal(run.bound, row.atBound === "True");
          const path = predict(m, run, engine);
          const result = scoreGame(path, m);
          assert.equal(result.scored, score);
          assert.equal(result.rows.filter((r) => r.obs && r.fit).length, fit);
          const ref = number === 1 ? row.lateRms : row.pairedRms;
          if (ref == null) assert.equal(result.rms, undefined);
          else {
            assert.ok(
              Math.abs(result.rms - ref) < 1e-8,
              `${clip}/${number} ${run.fit} ${run.type} ${engine} ${result.rms} vs ${ref}`,
            );
            assert.ok(
              Math.abs(result.rows.at(-1).vertical - row.endHeightError) < 1e-8,
            );
          }
          n++;
        }
    }
  }
  assert.equal(n, 160);
});

test("in-flight restarts keep the game pose and reproduce the same later score window", () => {
  const read = (variant) =>
    csvParse(
      readFileSync("reports/pass-slices" + variant + ".csv", "utf8"),
      autoType,
    );
  const estimated = read("-free"),
    preset = read("");
  let count = 0;
  for (const m of matches) {
    for (const source of m.free ? [m, m.free] : [m]) {
      const saved = source === m ? preset : estimated;
      for (const run of source.slices) {
        const ref = source.slices.find(
          (r) => r.type === run.type && r.motion === "continuedFit",
        );
        assert.deepEqual(run.opening.orient, ref.opening.orient);
        assert.deepEqual(run.opening.omega, ref.opening.omega);
        assert.equal(run.cutAt, m.cut);
        for (const engine of Object.keys(models)) {
          const expected = saved.filter(
            (r) =>
              r.clip === m.clip &&
              r.pass === m.pass &&
              r.type === run.type &&
              r.motion === run.motion &&
              r.engine === engine,
          );
          assert.equal(expected.length, 1);
          const path = predict(m, run, engine);
          assert.ok(
            path.slice(0, m.cut - m.start).every((r) => r.pending && !r.pos),
          );
          assert.ok(path[m.cut - m.start].pos);
          const { rms, scored } = scoreGame(path, m);
          assert.equal(scored, m.frames.filter((n) => n > m.cut).length);
          if (expected[0].pairedRms == null) assert.equal(rms, undefined);
          else assert.ok(Math.abs(rms - expected[0].pairedRms) < 1e-8);
          count++;
        }
      }
    }
  }
  assert.equal(count, 328);
});

test("the measured positions can change a score without changing the predicted disc", () => {
  const m = structuredClone(matches[0]);
  const path = predict(m, { opening: m.runs[0].opening });
  const expected = scoreGame(path, m);
  m.measured[0][0] += 10;
  assert.equal(scoreGame(path, m).rms, expected.rms);
  m.measured.at(-1)[1] += 4;
  assert.deepEqual(predict(m), path);
  assert.notEqual(scoreGame(path, m).rms, expected.rms);
  m.frames[1] = m.frames[0];
  assert.throws(() => scoreGame(path, m), /windows/);
  assert.throws(() => predict(m, m.runs[0], "future"), /Unknown/);
  assert.throws(() => predict({ ...m, dt: -1 }), /clock/);
});

test("an incomplete arc cannot earn a score by skipping difficult late observations", () => {
  const m = matches[0];
  const run = structuredClone(m.runs[0]);
  const path = predict(m);
  path.at(-1).pos = undefined;
  assert.equal(scoreGame(path, m).rms, undefined);
  run.samples.TDisc[1] = null;
  assert.throws(() => predict(m, run, "TDisc"), /resumed/);
  run.samples.TDisc[0][0] += 0.1;
  assert.throws(() => predict(m, run, "TDisc"), /starting/);
});
