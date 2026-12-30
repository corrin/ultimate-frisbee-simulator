import { GAIT_MIN_SPEED } from "../upstream/disc/src/sim/move/Gait.ts";

// At the transition out of an idle step, Feet.updateFeet can put the
// airborne foot back on its old plant. A view or a release that depends
// on that change of support cannot decide a pass.
export function leavingStance(actor) {
  const { feet, loco } = actor;
  if (
    !feet.seeded ||
    feet.wasMoving ||
    feet.free ||
    Math.hypot(loco.vel.x, loco.vel.z) < GAIT_MIN_SPEED
  )
    return;
  const airborne = [feet.L, feet.R]
    .filter((f) => !f.contact && f.stepT >= 0 && !f.pos.equals(f.plant))
    .map((foot) => ({ foot, from: foot.pos.clone(), old: foot.plant.clone() }));
  if (!airborne.length) return;
  return () => {
    if (!feet.wasMoving) return;
    for (const { foot, from, old } of airborne) {
      if (!foot.contact || !foot.pos.equals(old)) continue;
      return {
        id: actor.id,
        side: foot === feet.R ? "R" : "L",
        gap: from.distanceTo(old),
        from,
        old,
      };
    }
  };
}

export function checkView(fault) {
  if (fault)
    throw Object.assign(Error(
      "Player " +
        fault.id +
        " needs foot contact review before a view or touch",
    ), { stanceFault: fault });
}
