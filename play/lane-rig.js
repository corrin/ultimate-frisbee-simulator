import { Quaternion } from "three";
import {
  buildRig,
  randomBodyParams,
} from "../upstream/disc/src/entities/PlayerRig.ts";
import { Rng } from "../upstream/disc/src/sim/Rng.ts";
export function laneBody(id) {
  return randomBodyParams(new Rng(340 + id));
}

export function laneRig(p) {
  const body = laneBody(p.id);
  body.height = p.attr.height;
  return buildRig(body, { charDetail: 0.6, levels: 1 });
}

export function playerPose(rig, p) {
  const bones = rig.skeleton.bones;
  const rotations = new Float32Array(bones.length * 4);
  bones.forEach((bone, i) => bone.quaternion.toArray(rotations, i * 4));
  return {
    pos: rig.root.position.clone(),
    rotation: rig.root.quaternion.clone(),
    hip: rig.bones.pelvis.position.clone(),
    rotations,
    speed: p.vel.length(),
    foot: p.foot.contact ? p.foot.planted : null,
  };
}

export function poseRunner(rig, f, g = f, mix = 0) {
  const q = new Quaternion();
  rig.root.position.lerpVectors(f.pos, g.pos, mix);
  rig.root.quaternion.slerpQuaternions(f.rotation, g.rotation, mix);
  rig.bones.pelvis.position.lerpVectors(f.hip, g.hip, mix);
  rig.skeleton.bones.forEach((bone, i) =>
    bone.quaternion
      .fromArray(f.rotations, i * 4)
      .slerp(q.fromArray(g.rotations, i * 4), mix),
  );
}
