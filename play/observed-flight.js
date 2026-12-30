import {
  aeroProbe,
  createDiscState,
  cloneDiscState,
  simulate,
  isFiniteState,
  FIXED_DT,
} from "../upstream/disc/src/sim/DiscPhysics.ts";
import { touchesGrass } from "./disc-volume.js";

// A fitted or hand-mounted disc starts between engine steps. Read the
// aerodynamics at separation without advancing the camera clock.
export function releaseReadings(disc, wind) {
  const { alpha, airspeed } = aeroProbe(disc, wind);
  Object.assign(disc, { alpha, airspeed, spin: disc.omega.z });
}

export function airborneDisc({ position, velocity, orient, omega }) {
  const disc = createDiscState();
  disc.pos.fromArray(position);
  disc.vel.fromArray(velocity);
  disc.orient.fromArray(orient);
  disc.omega.fromArray(omega);
  if (!isFiniteState(disc)) throw Error("Invalid disc state");
  releaseReadings(disc);
  return disc;
}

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
  launch,
  times,
  dt = FIXED_DT,
  inspectTick,
) {
  const disc = airborneDisc(launch);
  const samples = [];
  const { ground } = passExposures(disc, times, dt, (d, ended) => {
    samples.push(ended ? null : [...d.pos.toArray(), ...d.orient.toArray()]);
  }, inspectTick);
  return { dt, ground: ground ?? null, samples };
}
