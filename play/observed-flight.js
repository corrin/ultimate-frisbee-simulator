import {
  createDiscState,
  cloneDiscState,
  simulate,
  isFiniteState,
  FIXED_DT,
} from "../upstream/disc/src/sim/DiscPhysics.ts";
import { touchesGrass } from "./disc-volume.js";

// Inspect off-clock exposures on a copy. Only whole physics ticks carry
// the live disc to the next observation. Ground contact ends scoring.
export function passExposures(state, times, dt, observe, inspectTick) {
  if (
    ![FIXED_DT, FIXED_DT / 2].includes(dt) ||
    !times.every(
      (t, i) => Number.isFinite(t) && t >= 0 && (!i || t > times[i - 1]),
    )
  ) {
    throw Error("Invalid measured flight clock");
  }
  let ground = touchesGrass(state) ? state.t : undefined,
    sample = state;
  if (ground === undefined) inspectTick?.(state);
  for (const time of times) {
    while (time - state.t >= dt - 1e-10) {
      simulate(state, dt);
      if (touchesGrass(state)) ground ??= state.t;
      if (ground === undefined) inspectTick?.(state);
    }
    sample = cloneDiscState(state);
    if (time - state.t > 1e-10) simulate(sample, time - state.t);
    if (!isFiniteState(sample)) throw Error("Nonfinite disc state");
    if (touchesGrass(sample)) ground ??= sample.t;
    observe(sample, ground !== undefined);
  }
  return { ground, sample };
}

// Measured launches can have off-axis rotation. Body +Z is the plate normal.
export function measuredFlight(
  { position, velocity, orient, omega },
  times,
  dt = FIXED_DT,
) {
  const disc = createDiscState();
  disc.pos.fromArray(position);
  disc.vel.fromArray(velocity);
  disc.orient.fromArray(orient);
  disc.omega.fromArray(omega);
  const samples = [];
  const { ground } = passExposures(disc, times, dt, (d, ended) => {
    samples.push(ended ? null : [...d.pos.toArray(), ...d.orient.toArray()]);
  });
  return { dt, ground: ground ?? null, samples };
}
