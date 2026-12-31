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

// The posed support can change without a motor footstep. A reach or
// sightline after this event cannot establish a play on the field.
export function watchPlant({ feet, loco }) {
  const held = {};
  return (t) => {
    let fault;
    for (const side of ["L", "R"]) {
      const track = feet[side];
      const before = held[side];
      if (feet.free || !track.contact || !feet.wasMoving) {
        held[side] = null;
        continue;
      }
      if (before && before.time === loco.foot.t && !before.pin.equals(track.plant)) {
        const gap = before.pin.distanceTo(track.plant);
        fault ??= { kind: "Planted foot moved", id: loco.id, t, side, gap };
      }
      held[side] = { time: loco.foot.t, pin: track.plant.clone() };
    }
    return fault;
  };
}

// A nearly unchanged wrist or ankle position can conceal a half-turn.
// A quarter-turn within a 120 or 240 Hz interval calls for review. This
// catches branch changes in the rig without assuming a safe joint speed.
export function watchReach({ rig, loco }) {
  const joints = rig.skeleton.bones
    .filter(({ name }) => /^(upperArm|foreArm|hand|thigh|shin|foot)_[LR]$/.test(name))
    .map((bone) => ({ bone, last: bone.quaternion.clone() }));
  if (joints.length !== 12) throw Error("Incomplete legs or arms in a receiving play");
  let seeded = false;
  return (t) => {
    let warning;
    for (const { bone, last } of joints) {
      if (seeded) {
        const angle = last.angleTo(bone.quaternion);
        if (!Number.isFinite(angle)) throw Error("Missing joint rotation");
        if (angle > Math.PI / 2 && (!warning || angle > warning.angle))
          warning = { kind: "Joint turn needs review", id: loco.id, t, joint: bone.name, angle };
      }
      last.copy(bone.quaternion).normalize();
    }
    seeded = true;
    return warning;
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
