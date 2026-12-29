import {
  createDiscState,
  simulate,
  FIXED_DT,
} from "../upstream/disc/src/sim/DiscPhysics.ts";

// Measured launches can have off-axis rotation. Body +Z is the plate normal.
export function measuredFlight(
  { position, velocity, orient, omega },
  times,
  dt = FIXED_DT,
) {
  if (
    ![FIXED_DT, FIXED_DT / 2].includes(dt) ||
    !times.every(
      (t, i) => Number.isFinite(t) && t >= 0 && (!i || t > times[i - 1]),
    )
  ) {
    throw Error("Invalid measured flight clock");
  }

  const disc = createDiscState();
  disc.pos.fromArray(position);
  disc.vel.fromArray(velocity);
  disc.orient.fromArray(orient);
  disc.omega.fromArray(omega);
  const samples = [];
  let ground = null;
  const pos = disc.pos.clone(),
    previousAttitude = disc.orient.clone();
  // Interpolate output only. The integration clock stays at 120 or 240 Hz.
  for (const t of times) {
    while (disc.t + 1e-10 < t && !disc.touchedGround) {
      pos.copy(disc.pos);
      previousAttitude.copy(disc.orient);
      simulate(disc, dt);
    }
    if (disc.touchedGround) ground ??= disc.t;
    const f = 1 - (disc.t - t) / dt;
    if (ground !== null) samples.push(null);
    else if (Math.abs(disc.t - t) < 1e-10)
      samples.push([...disc.pos.toArray(), ...disc.orient.toArray()]);
    else
      samples.push([
        ...pos.clone().lerp(disc.pos, f).toArray(),
        ...previousAttitude.clone().slerp(disc.orient, f).toArray(),
      ]);
  }
  return { dt, ground, samples };
}
