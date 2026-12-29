import { createInterface } from "node:readline";
import { Vector3 } from "three";
import {
  throwDisc,
  cloneDiscState,
  simulate,
  FIXED_DT,
  isFiniteState,
} from "../upstream/disc/src/sim/DiscPhysics.ts";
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
    low: [-Math.PI, 0, SOLVE_ELEV_LO, -SOLVE_BANK_MAX, -Math.PI / 2],
    high: [Math.PI, 1, SOLVE_ELEV_HI, SOLVE_BANK_MAX, Math.PI / 2],
  }),
);

// This describes a disc already clear of the mark. The package supplies
// both signs of spin and the velocity-relative plate convention.
for await (const line of createInterface({ input: process.stdin })) {
  const { type, spin, shot, times, half } = JSON.parse(line);
  const [x, y, h, heading, power, angle, bank, nose = 0] = shot;
  const state = throwDisc(
    type,
    new Vector3(x, h, y),
    new Vector3(Math.cos(heading), 0, Math.sin(heading)),
    power,
    angle,
    spin,
    { bank, nose, hand: "R" },
  );
  const step = half ? FIXED_DT / 2 : FIXED_DT;
  const capture = (disc) => ({
    position: disc.pos.toArray(),
    velocity: disc.vel.toArray(),
    orient: disc.orient.toArray(),
    omega: disc.omega.toArray(),
  });
  const opening = capture(state),
    path = [];
  let ground,
    sample = state;
  for (const time of times) {
    if (!Number.isFinite(time) || time < 0 || time < sample.t - 1e-10)
      throw Error("Inconsistent observation clock");
    while (time - state.t >= step - 1e-10) {
      simulate(state, step);
      if (state.touchedGround) ground ??= state.t;
    }
    // An off-clock exposure can inspect a fraction of the next step.
    // Only the native full steps carry the flight to later exposures.
    sample = cloneDiscState(state);
    if (time - state.t > 1e-10) simulate(sample, time - state.t);
    if (!isFiniteState(sample)) throw Error("Nonfinite disc state");
    path.push([sample.pos.x, sample.pos.z, sample.pos.y]);
  }
  if (sample.touchedGround) ground ??= sample.t;
  console.log(JSON.stringify({ opening, path, ground, end: capture(sample) }));
}
