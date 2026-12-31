import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { handlerSwing, isolatedSwing } from "./swing-poses.js";
import demo from "../reports/swing-poses.json" with { type: "json" };

test("O6 attempts the recorded pivot orders even when the support check fails", () => {
  for (const step of ["square", "early", "turn"]) {
    const track = handlerSwing(step, "forehand");
    const play = demo["O6/forehand/" + step];
    assert.equal(track.blocked, play.blocked);
    assert.equal(play.blocked, {
      square: "Review carry transition", early: "Review animated pivot", turn: "Travel",
    }[step]);
    const event = track.samples.findIndex(
      (p) => Math.abs(p.t - track.key) < 1e-8,
    );
    const release = track.samples[event];
    assert.ok(Math.abs(release.t - 1.4) < 1e-8);
    for (const [offset, frame] of play.poses.entries()) {
      const p = track.samples[event - play.key - 30 + offset];
      assert.ok(Math.abs(frame.t - p.t) < 1e-6);
      for (const [id, point] of Object.entries(frame.joints))
        assert.ok(p[id].distanceTo(new Vector3(...point)) < 0.0001);
      assert.ok(Math.abs(p.flexion - frame.flexion) < 0.001);
    }
  }
});

test("O7's elbow reaches its last bend before the release cue at both powers", () => {
  for (const type of ["forehand", "backhand"])
    for (const power of [0.05, 1]) {
      const { samples, dt } = isolatedSwing(type, power, 120);
      const p = samples.at(-1),
        q = samples.at(-2);
      assert.equal(p.t, 0);
      assert.ok(Math.abs(p.flexion - q.flexion) / dt < 0.01);
      assert.ok(p.wristR.distanceTo(q.wristR) / dt < 0.02);
      assert.ok(
        Math.abs(p.flexion - (type === "forehand" ? 49.017 : 31.856)) < 0.002,
      );
      assert.ok(samples.at(-7).flexion > p.flexion + 50);
    }
});
