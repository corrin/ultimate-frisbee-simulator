import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { DISC } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { handContact } from "./hands.js";

test("a moving mark can contact between samples but cannot reach above the volume", () => {
  const a = new Vector3(-0.2, 0, 0),
    b = new Vector3(0.2, 0, 0);
  const hit = handContact(a, b);
  assert.ok(hit > 0 && hit < 0.5);
  assert.ok(Math.abs(hit - handContact(a, new Vector3()) / 2) < 1e-10);
  a.y = b.y = DISC.radius + 0.001;
  assert.equal(handContact(a, b), undefined);
});
