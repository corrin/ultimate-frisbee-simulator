import { readFileSync } from "node:fs";
import {
  createDiscState,
  simulate,
  FIXED_DT,
} from "../upstream/disc/src/sim/DiscPhysics.ts";

// Hummel's fitted throw includes off-axis rotation at the first camera sample.
const { position, velocity, orient, omega, times } = JSON.parse(
  readFileSync(0, "utf8"),
);
const results = [];
for (const dt of [FIXED_DT, FIXED_DT / 2]) {
  const disc = createDiscState();
  disc.pos.fromArray(position);
  disc.vel.fromArray(velocity);
  disc.orient.fromArray(orient);
  disc.omega.fromArray(omega);
  const samples = [];
  let ground = null;
  for (const t of times) {
    while (disc.t + dt / 2 < t && !disc.touchedGround) simulate(disc, dt);
    if (disc.touchedGround) ground ??= disc.t;
    if (ground === null && Math.abs(disc.t - t) > 1e-8)
      throw Error("Off-clock observation");
    samples.push(ground === null ? disc.pos.toArray() : null);
  }
  results.push({ dt, ground, samples });
}
console.log(JSON.stringify(results));
