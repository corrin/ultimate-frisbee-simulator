import assert from "node:assert/strict";
import test from "node:test";
import { cutAim } from "./cut-aim.js";

test("U9 requests the disc jog toward the current field point with arrival braking", () => {
  const go = cutAim();
  const far = go([44, 24, 47, 28]);
  assert.equal(far.mode, "jog");
  assert.deepEqual(far.dir, { x: 0.6, z: 0.8 });
  assert.ok(Math.abs(far.speed - 3.654) < 1e-10);
  const near = go([47.55, 28, 47, 28]);
  assert.deepEqual(near.dir, { x: -1, z: 0 });
  assert.ok(Math.abs(near.speed - far.speed / 2) < 1e-10);
  const stop = go([47, 28, 47, 28]);
  assert.equal(stop.dir, null);
  assert.equal(stop.speed, 0);
  assert.equal(go([44, 24, 47, 28, 3]).speed, 3);
  assert.ok(Math.abs(go([47.55, 28, 47, 28, 3]).speed - 1.5) < 1e-9);
  assert.throws(() => go([44, 24, 47, 28, 7]), /pace/);
  assert.deepEqual(go([44, 24, 47, 28]), far);
});
