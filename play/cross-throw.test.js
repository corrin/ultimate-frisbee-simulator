import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { csvParse, max } from "d3";
import { crossingOrder, crossingPeaks, crossingReplay } from "./cross-throw.js";
import { savedThrow } from "./throw-choices.js";
import { openingFlight } from "./throw-order.js";

for (const source of ["disc120", "TDisc"]) {
  test(`every O2 order fitted in ${source} replays the Python launch and scores in all three models`, () => {
    const scores = csvParse(readFileSync(`reports/cross-${source}-transfer.csv`, "utf8"));
    const trials = JSON.parse(readFileSync(`reports/cross-${source}-orders.json`, "utf8"));
    assert.equal(trials.length, 8);
    for (const trial of trials) {
      const { method, early } = trial;
      const plan = crossingOrder(method, early, source);
      assert.deepEqual(openingFlight(plan), trial.flight);
      for (const hz of [120, 240, "TDisc"]) {
        const replay = crossingReplay(plan, hz);
        assert.equal(replay.frames.length, 71);
        assert.equal(replay.rows.filter((r) => r.site).length, 68);
        assert.equal(replay.rows.filter((r) => r.leftCamera.spot).length, 136);
        assert.equal(replay.rows.filter((r) => r.rightCamera?.spot).length, 70);
        assert.equal(replay.frames[0].leftCamera.frame, 1305);
        assert.equal(replay.frames.at(-1).rightCamera.frame, 724);
        const check = scores.filter((r) => r.method === method && r.model === (hz === "TDisc" ? hz : "disc" + hz) &&
          (r.early === "True") === early && r.rig === "field" && +r.shift === -3);
        assert.equal(check.length, early ? 2 : 1);
        for (const row of check) {
          const fit = row.part === "fit";
          const peak = crossingPeaks(replay, fit);
          const observed = replay.rows.filter((r) => r.i && r.fit === fit);
          assert.equal(observed.length, +row.expected);
          assert.equal(observed.filter((r) => r.shot).length, +row.count);
          if (row.ground) assert.equal(peak.ground, +row.ground);
          else for (const key of ["left", "right", "space"]) {
            assert.ok(Math.abs(peak[key] - +row[key]) < 1e-8);
          }
        }
      }
    }
  });
}

test("an adjacent left-camera frame shifts 3D depth without changing the score", () => {
  const replay = crossingReplay(crossingOrder("depth", false, "TDisc"), "TDisc");
  const pairs = replay.frames.filter((r) => r.earlier);
  assert.equal(pairs.length, 68);
  const peak = max(pairs, (r) => r.shift);
  assert.ok(Math.abs(peak - 0.3729) < 0.0001);
  assert.equal(pairs.find((r) => r.shift === peak).i, 114);
  assert.ok(Math.abs(crossingPeaks(replay, true).space - 0.18057) < 0.0001);
});

test("a different throw or release cannot borrow the offline path", () => {
  assert.throws(() => crossingOrder("depth", false, "other"));
  const fitted = crossingOrder("depth", false, "TDisc");
  fitted.launch.order.heading += 0.002;
  assert.throws(() => crossingReplay(fitted, "TDisc"));
  const shift = crossingOrder("depth", true);
  shift.launch.position[0] += 0.001;
  assert.throws(() => crossingReplay(shift, "TDisc"));
});

test("a close image fit can leave the other camera metres away", () => {
  const left = crossingOrder("left", false);
  const run = crossingReplay(left, 120);
  assert.ok(max(run.rows, (r) => r.left) < 0.1);
  assert.ok(max(run.rows, (r) => r.right) > 3);
  assert.ok(max(run.rows, (r) => r.space) > 14);
  assert.throws(() => crossingOrder("both", false));
  assert.throws(() => crossingReplay(left, 90));
});

test("a saved O2 decision cannot carry a new release point or the sightlines", () => {
  const plan = crossingOrder("depth", true);
  const file = JSON.stringify(plan.launch.order);
  assert.deepEqual(savedThrow(plan, file), plan.launch);
  assert.throws(() => savedThrow(plan, JSON.stringify(plan.launch)));
  const other = crossingOrder("left", true);
  const order = savedThrow(other, file);
  assert.deepEqual(order.position, other.launch.position);
  assert.notDeepEqual(order.position, plan.launch.position);
  assert.deepEqual(openingFlight({ launch: order }).velocity, openingFlight(plan).velocity);
  assert.throws(() => savedThrow(other, JSON.stringify({ ...order.order, arrival: 724 })));
});
