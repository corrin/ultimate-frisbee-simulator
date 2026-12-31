import { Quaternion, Vector3 } from "three";
import { CCDIKSolver } from "@upf-gti/ikthree";
import { B } from "../upstream/disc/src/entities/anim/Kine.ts";

// During O9's gather the same ankle point can have opposite shin rolls.
// The airborne transition inherits the rotation as well as the point.
// Keep the running controller's knees and both foot targets. Ask the IK
// package to reach each ankle from the rig's bind orientation.
export async function takeoffSolver(name) {
  if (name === "takeoff") return (handle) => takeoff(handle);
  if (!["fabrik", "ccd", "two"].includes(name)) throw Error("Unknown takeoff comparison");
  const { load } = await import("@hackbuild/ik");
  await load();
  const { solveChain, solveTwoBone } = await import("@hackbuild/ik/three");
  return (handle) => takeoff(handle, (thigh, shin, foot, target) => {
    if (name === "two") {
      const pole = shin.getWorldPosition(new Vector3()).sub(thigh.getWorldPosition(new Vector3()));
      solveTwoBone(thigh, shin, foot, target, pole);
    } else solveChain([shin, foot], target, { method: name });
  });
}

function takeoff({ rig, kine, feet }, compare) {
  const legs = ["L", "R"].map((side) => {
    const thigh = rig.bones["thigh_" + side];
    const shin = rig.bones["shin_" + side];
    const foot = rig.bones["foot_" + side];
    const bind = new Quaternion().fromArray(kine.bindQ, B[shin.name] * 4);
    const position = new Vector3(), orientation = new Quaternion(), parent = new Quaternion();
    const ik = compare ? null : new CCDIKSolver(rig.skeleton);
    const chain = [foot, shin].map((bone) => rig.skeleton.bones.indexOf(bone));
    if (chain.includes(-1)) throw Error("Missing ankle on the approach");
    ik?.createChain(chain, [null, null], { position }, side);
    return () => {
      foot.getWorldPosition(position);
      foot.getWorldQuaternion(orientation);
      shin.quaternion.copy(bind);
      if (compare) compare(thigh, shin, foot, position);
      else {
        shin.updateWorldMatrix(true, true);
        ik.update();
      }
      foot.quaternion.copy(shin.getWorldQuaternion(parent).invert().multiply(orientation));
    };
  });
  return () => {
    if (!feet.free) for (const solve of legs) solve();
  };
}
