import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
import { createDiscState, DISC } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { touchesGrass } from "./disc-volume.js";
import { passExposures } from "./observed-flight.js";
import { release } from "./disc.js";

test("a flat disc clears at a height where the edge of a vertical plate is in grass", () => {
  const disc = createDiscState();
  disc.groundY = 3;
  disc.pos.y = disc.groundY + 0.08;
  const up = new Vector3(0, 1, 0);
  disc.orient.setFromUnitVectors(new Vector3(0, 0, 1), up);
  assert.equal(touchesGrass(disc), false);
  disc.orient.identity();
  assert.equal(touchesGrass(disc), true);
  disc.pos.y = disc.groundY + DISC.radius + 1e-4;
  assert.equal(touchesGrass(disc), false);
  disc.pos.y -= 2e-4;
  assert.equal(touchesGrass(disc), true);
});

test("a throw through the turf cannot enter play, even between two camera exposures", () => {
  for (const rate of [120, 240]) {
    const disc = createDiscState();
    disc.pos.y = 0.12;
    disc.vel.set(7, 6, 0);
    disc.omega.set(0, 0, 50);
    const { ground } = passExposures(
      disc,
      [0.01, 0.02],
      1 / rate,
      (_, landed) => assert.ok(landed),
      () => assert.fail("An apparent rebound triggered a reach check"),
    );
    assert.equal(ground, 0);
  }
});

test("a player cannot launch through the grass and recover a catchable disc", () => {
  const origin = { x: 1, y: 2, height: 0.001 };
  const thrower = release(
    origin,
    { type: "forehand", aim: [12, 2], power: 0.5, spin: 0.9 },
    { angle: 0.3 },
  );
  const shot = thrower.read();
  assert.equal(shot.ground, true);
  thrower.advance(1 / 120);
  assert.deepEqual(thrower.read(), shot);
});
