import { Quaternion, Vector3 } from "three";
import { load } from "@hackbuild/organic";
import { PoseInertializer } from "@hackbuild/organic/three";
import { B } from "../upstream/disc/src/entities/anim/Kine.ts";
import { poseArms as runningArms } from "../upstream/disc-arm-watch/src/entities/anim/Gaits.ts";
import { poseArms as strideArms } from "../upstream/disc-arm-stride/src/entities/anim/Gaits.ts";
import { takeoffSolver } from "./catch-takeoff.js";

const takeoffs = ["takeoff", "ccd", "fabrik", "two"];
const choices = {
  ...Object.fromEntries(takeoffs.map((key) => [key, runningArms])),
  gather: runningArms, swing: runningArms, stride: strideArms, plain: strideArms,
  watchBody: runningArms, strideBody: runningArms,
};

// O9 must keep both hands separate on the run-up as well as on the bid.
// Compare the published arm and leg solvers over the same cuts and jump.
export async function runningLayer(name, runners) {
  if (!Object.hasOwn(choices, name)) throw Error("Unknown reception approach");
  if (name !== "plain") await load();
  const stance = name === "gather" ? await takeoffSolver("takeoff") :
    takeoffs.includes(name) ? await takeoffSolver(name) : null;
  const build = (handle) => {
    const layer = receiveOnRun(handle, choices[name], name !== "plain", stance?.(handle));
    runners?.push(layer);
    return layer;
  };
  if (takeoffs.includes(name) || name === "watchBody")
    build.Animator = (await import("../upstream/disc-arm-watch/src/entities/Animator.ts")).Animator;
  if (name === "strideBody")
    build.Animator = (await import("../upstream/disc-arm-stride/src/entities/Animator.ts")).Animator;
  return build;
}

function receiveOnRun(h, arms, transition, settle) {
  const { kine, rig, pose, loco, body } = h;
  const armBones = ["L", "R"].flatMap((side) =>
    ["clavicle", "upperArm", "foreArm", "hand"].map((name) => rig.bones[name + "_" + side]));
  const hips = rig.bones.pelvis;
  const swing = transition && new PoseInertializer(armBones, { positions: [] });
  const flight = transition && new PoseInertializer(kine.bones.filter((b) => !armBones.includes(b)),
    { positions: [hips] });
  const rotation = new Quaternion();
  const rest = new Vector3().fromArray(kine.bindP, B.pelvis * 3);
  let state, moving, air;
  return {
    pose(animator, dt) {
      // disc's idle arm preset switches at 0.35 m/s. Only takeoff
      // and landing change the airborne layer under the receiver.
      const running = loco.vel.length() >= 0.35;
      const jump = loco.air.airborne !== air;
      if (transition && air !== undefined && (jump || state !== loco.state || moving !== running)) {
        swing.capture();
        if (jump) flight.capture();
      }
      animator.update(dt);
      // The free-body layer owns the jump, layout and recovery.
      if (!h.feet.free && !h.markW && !h.carrying && !h.throwing.active && !h.reachPos) {
        arms(body, pose, loco);
        kine.fk(pose);
        kine.commit(pose);
      }
      if (!transition) return;
      settle?.();
      swing.apply(dt, 0.15);
      flight.apply(dt, 0.15);
      // Organic works in bone space. disc takes bind-relative rotations
      // for the pose that the two catch arms share.
      for (const bone of kine.bones) {
        const i = B[bone.name];
        rotation.fromArray(kine.invBindQ, i * 4).multiply(bone.quaternion);
        pose.setQuat(i, rotation);
      }
      pose.hip.copy(hips.position).sub(rest);
      kine.fk(pose);
      kine.commit(pose);
      state = loco.state;
      moving = running;
      air = loco.air.airborne;
    },
    dispose() {
      if (!transition) return;
      swing.dispose();
      flight.dispose();
    },
  };
}
