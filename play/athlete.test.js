import { test } from "node:test";
import assert from "node:assert/strict";
import { Scene } from "three";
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
