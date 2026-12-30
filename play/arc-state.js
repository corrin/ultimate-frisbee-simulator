import { createInterface } from "node:readline";
import { Vector3 } from "three";
import {
  discNormal,
  throwDisc,
  throwSpeed,
  FIXED_DT,
} from "../upstream/disc/src/sim/DiscPhysics.ts";
import { passExposures } from "./observed-flight.js";
import {
  SOLVE_BANK_MAX,
  SOLVE_ELEV_HI,
  SOLVE_ELEV_LO,
} from "../upstream/disc/src/sim/aero/ThrowSolver.ts";
import { makeAttributes } from "../upstream/disc/src/sim/AI.ts";
import { Rng } from "../upstream/disc/src/sim/Rng.ts";

const handler = makeAttributes(new Rng(0x10c05eed), "handler");
console.log(
  JSON.stringify({
    dt: FIXED_DT,
    spin: 0.45 + (0.55 * handler.throwPower) / 100,
    speedSeeds: Object.fromEntries(
      ["forehand", "backhand", "push"].map((type) => [
        type,
        [0.25, 0.55].map((power) => throwSpeed(type, power)),
      ]),
    ),
    low: [-Math.PI, 0, SOLVE_ELEV_LO, -SOLVE_BANK_MAX, -Math.PI / 2],
    high: [Math.PI, 1, SOLVE_ELEV_HI, SOLVE_BANK_MAX, Math.PI / 2],
  }),
);

// This describes a disc already clear of the mark. The package supplies
// both signs of spin and the velocity-relative plate convention.
for await (const line of createInterface({ input: process.stdin })) {
  const { type, spin, shot, times, half, airspeed, hand = "R", normals } = JSON.parse(line);
  const [x, y, h, heading, drive, angle, bank, nose = 0] = shot;
  if (!Number.isFinite(drive) || drive < 0 || (!airspeed && drive > 1))
    throw Error("Invalid airborne speed or throw power");
  const state = throwDisc(
    type,
    new Vector3(x, h, y),
    new Vector3(Math.cos(heading), 0, Math.sin(heading)),
    airspeed ? 0 : drive,
    angle,
    spin,
    { bank, nose, hand, speed: airspeed ? drive : undefined },
  );
  const step = half ? FIXED_DT / 2 : FIXED_DT;
  const capture = (disc) => ({
    position: disc.pos.toArray(),
    velocity: disc.vel.toArray(),
    orient: disc.orient.toArray(),
    omega: disc.omega.toArray(),
  });
  const opening = capture(state), path = [], faces = [];
  const { ground, sample } = passExposures(state, times, step, (d, landed) => {
    if (landed) return;
    path.push([d.pos.x, d.pos.z, d.pos.y]);
    if (normals) faces.push(discNormal(d).toArray());
  });
  console.log(
    JSON.stringify({
      opening,
      ...(normals && { faces }),
      path,
      ground,
      end: ground === undefined ? capture(sample) : null,
    }),
  );
}
