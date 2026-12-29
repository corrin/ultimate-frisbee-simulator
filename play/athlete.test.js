import { gripRelease, heldPlane } from "./hands.js";
import { readFileSync } from "node:fs";
import { autoType, csvParse, mean } from "d3";
import { test } from "node:test";
import assert from "node:assert/strict";
import { Scene } from "three";
import { stopComparison } from "./check-stop.js";
import { bakeLane } from "./athlete.js";
import { run } from "./run.js";
import { settled } from "./disc.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };

test("the player view preserves every recorded-clock lane position and arm pose", () => {
  const initial = passage(play)[0];
  const actors = new Map();
  const frames = bakeLane(new Scene(), actors, initial, play, settled);
  const lane = run(initial, play, settled);
  assert.equal(frames.length, (lane.frames.length - 1) * 6 + 1);
  assert.equal(actors.size, 14);
  for (const [i, sample] of lane.frames.entries()) {
    for (const p of sample.players) {
      const pose = frames[i * 6].people.get(p.id);
      assert.equal(pose.pos.x, p.x);
      assert.equal(pose.pos.z, p.y);
      assert.equal(pose.speed, p.speed);
      assert.ok(pose.rotations.every(Number.isFinite));
    }
  }
  const { rig } = actors.get(9);
  for (const name of ["upperArm_L", "upperArm_R", "foreArm_L", "foreArm_R"]) {
    const index = rig.skeleton.bones.indexOf(rig.bones[name]);
    assert.ok(index >= 0);
    const rotation = (f) =>
      f.people.get(9).rotations.slice(4 * index, 4 * index + 4);
    assert.notDeepEqual(rotation(frames[0]), rotation(frames[72]));
  }
});

for (const layer of ["stride", "stops"])
  test(layer + " preserves paths, feet, other bones and release", () => {
    const actors = new Map();
    const states = [];
    const original = bakeLane(
      new Scene(),
      new Map(),
      passage(play)[0],
      play,
      settled,
      undefined,
      layer === "stride" ? { weight: () => 0 } : { stops: false },
    );
    const live = bakeLane(
      new Scene(),
      actors,
      passage(play)[0],
      play,
      settled,
      (t, p) => {
        states.push(p.state);
      },
    );
    assert.equal(live.length, original.length);
    const changed = new Set();
    let tick = 0;
    for (const [i, { people, ...disc }] of live.entries()) {
      const { people: before, ...expected } = original[i];
      assert.deepEqual(disc, expected);
      for (const [id, { rotations, ...body }] of people) {
        const state = states[tick++];
        const { rotations: prior, ...base } = before.get(id);
        assert.deepEqual(body, base);
        const { rig } = actors.get(id);
        rotations.forEach((value, k) => {
          if (value === prior[k]) return;
          assert.ok(Number.isFinite(value));
          assert.notEqual(id, play.pass.id);

          const bone = rig.skeleton.bones[Math.floor(k / 4)];
          if (layer === "stops") {
            assert.equal(state, "idle");
            assert.match(bone.name, /^(clavicle|upperArm|foreArm|hand)_[RL]$/);
            if (id === 11) changed.add(bone.name);
            return;
          }
          assert.ok(["jog", "run", "sprint"].includes(state));
          assert.ok([rig.bones.foreArm_L, rig.bones.foreArm_R].includes(bone));
          if (id === 9) changed.add(bone.name);
        });
      }
    }
    if (layer === "stride") assert.equal(changed.size, 2);
    else assert.ok(changed.has("foreArm_R"));
  });

test("lane elbow distribution improves against five non-source clips", () => {
  const data = csvParse(readFileSync("reports/arms.csv", "utf8"), autoType);
  for (const speed of [1, 2, 3, 4, 5]) {
    const rows = data.filter((r) => r.speed === speed);
    const references = rows.filter(
      (r) => /^(run|sprint)/.test(r.name) && r.name !== "sprint1_subject2",
    );
    assert.equal(references.length, 5);
    function error(name) {
      const row = rows.find((r) => r.name === name);
      return mean(references, (r) =>
        mean(["elbow05", "elbow50", "elbow95"], (k) => Math.abs(row[k] - r[k])),
      );
    }
    assert.ok(error("lane cutters") < error("original"));
    assert.ok(error("lane cutters") < error("direct"));
  }
});

test("O11's right hand settles in both plays without shifting the jump to startup", () => {
  const comparisons = stopComparison();
  for (const players of [2, 14]) {
    const [before, after] = comparisons.filter((r) => r.players === players);
    assert.equal(after.startMetres, before.startMetres);
    assert.ok(after.handMetres < before.handMetres);
  }
});

test("O7 launches from the visible disc in hand with the same 14 player paths", () => {
  const start = passage(play)[0];
  const frames = bakeLane(new Scene(), new Map(), start, play, gripRelease);
  const i = frames.findIndex((f) => !f.held);
  assert.equal(i, play.pass.at * 60);
  assert.ok(frames[i].pos.distanceTo(frames[i - 1].pos) < 0.001);
  const lane = run(start, play, gripRelease);
  for (const [j, { disc }] of lane.frames.slice(0, 12).entries()) {
    assert.deepEqual(frames[j * 6].pos.toArray(), [
      disc.x,
      disc.height,
      disc.y,
    ]);
    assert.deepEqual(frames[j * 6].normal.toArray(), disc.normal);
  }
  const origin = lane.frames.find((f) => f.t === lane.releaseTime).disc;
  assert.deepEqual(frames[i].pos.toArray(), [
    origin.x,
    origin.height,
    origin.y,
  ]);
  const paths = (engine) =>
    run(start, play, engine).frames.map((f) => f.players);
  assert.deepEqual(paths(gripRelease), paths(settled));
  assert.deepEqual(run(start, play, gripRelease), lane);
});

test("the held plate follows O7's grip through the launch frame", () => {
  const frames = bakeLane(
    new Scene(),
    new Map(),
    passage(play)[0],
    play,
    heldPlane,
  );
  const i = frames.findIndex((f) => !f.held);
  assert.equal(i, play.pass.at * 60);
  assert.ok(frames[i].pos.distanceTo(frames[i - 1].pos) < 0.001);
  assert.ok(frames[i].normal.angleTo(frames[i - 1].normal) < 0.01);
  assert.ok(frames[i + 1].pos.distanceTo(frames[i].pos) > 0.1);
});
