import { CCDIKSolver } from "@upf-gti/ikthree";
import { Matrix4, Object3D, Quaternion, Vector3 } from "three";
import { B, frameQuat } from "../upstream/disc/src/entities/anim/Kine.ts";
import { DISC } from "../upstream/disc/src/sim/DiscPhysics.ts";
import model from "../reports/catch-arm-range.json" with { type: "json" };

const point = (bone) => bone.getWorldPosition(new Vector3());

export function wristBend(rig, side) {
  const at = (part) => point(rig.bones[part + "_" + side]);
  const wrist = at("hand");
  const fingers = at("middle01").sub(wrist);
  return fingers.angleTo(wrist.sub(at("foreArm")));
}

// UPF defines polar zero along the bind direction to the effector.
// Centre the catch cone on the extended forearm. MyoArm's largest
// elbow–wrist–knuckle angle is only an outer bound on feasible poses.
function catchingHand({ rig, kine }, ik, side) {
  const hand = rig.bones["hand_" + side];
  const knuckle = rig.bones["middle01_" + side];
  const index = B[hand.name];
  const bind = new Quaternion().fromArray(kine.bindQ, index * 4);
  const middle = knuckle.position.clone().applyQuaternion(bind);
  const basis = new Matrix4().lookAt(middle, new Vector3(), Object3D.DEFAULT_UP);
  const axis = hand.position.clone().transformDirection(basis.invert());
  const bend = model.arms[side].bend;
  const position = new Vector3();
  const chain = [knuckle, hand].map((bone) => rig.skeleton.bones.indexOf(bone));
  if (chain.includes(-1) || !Number.isFinite(bend) || model.units !== "radians")
    throw Error("Missing catch wrist constraint");
  // Reserve the solver's smallest angular step before the float32
  // pose round trip. Check the committed knuckles against the full bound.
  const polar = [0, bend - Math.acos(ik.thresholdCosAngle)];
  const cap = { type: CCDIKSolver.JOINTTYPES.BALLSOCKET, polar, axis };
  ik.createChain(chain, [null, cap], { position }, side);
  return { hand, side, index, bend, position, sign: side === "L" ? 1 : -1,
    opening: hand.getWorldQuaternion(new Quaternion()) };
}

// The catch pose supplies elbow and wrist points. UPF fits the joints
// from their bind orientations to avoid carrying an inverted roll into
// the fingers. During a cut or jump, keep disc's moving shoulder.
export function receivingJoints({ rig, kine, pose, catching }, standing) {
  const one = catching.kind === "rim" || catching.kind === "trail";
  const sides = one ? [catching.hand === 1 ? "L" : "R"] : ["L", "R"];
  const targets = standing ? [["upperArm", "foreArm"], ["foreArm", "hand"]] : [["foreArm", "hand"]];
  const turns = targets.map(([part, goal]) => {
    const ik = new CCDIKSolver(rig.skeleton);
    const joints = sides.map((side) => {
      const joint = rig.bones[part + "_" + side];
      const end = rig.bones[goal + "_" + side];
      const index = B[joint.name];
      const bind = new Quaternion().fromArray(kine.bindQ, index * 4);
      const position = new Vector3();
      const chain = [end, joint].map((bone) => rig.skeleton.bones.indexOf(bone));
      if (chain.includes(-1)) throw Error("Missing receiving arm");
      ik.createChain(chain, [null, null], { position }, side);
      return { joint, end, index, bind, position };
    });
    return { joints, ik };
  });
  const inverse = new Quaternion();
  return () => {
    kine.fk(pose);
    kine.commit(pose);
    for (const { joints } of turns)
      for (const { end, position } of joints) end.getWorldPosition(position);
    for (const { joints, ik } of turns) {
      for (const { joint, bind } of joints) {
        joint.quaternion.copy(bind);
        joint.updateWorldMatrix(true, true);
      }
      ik.update();
      for (const { joint, index } of joints)
        pose.setQuat(index, inverse.fromArray(kine.invBindQ, index * 4).multiply(joint.quaternion));
    }
  };
}

export function presentHands(handle, crossing, gripStyle) {
  const { rig, catching, frame, pose, kine } = handle;
  const { kind } = catching;
  const stretch = kind === "rim" || kind === "trail";
  const sides = stretch ? [catching.hand === 1 ? "L" : "R"] : ["L", "R"];
  const high = stretch && crossing.y > point(rig.bones["upperArm_" + sides[0]]).y;
  const ik = new CCDIKSolver(rig.skeleton);
  const hands = sides.map((side) => catchingHand(handle, ik, side));
  const offer = (aim, incoming, plane, offers) => {
    const forward = frame.dirToWorld(0, 0, 1, new Vector3());
    const toward = incoming ? new Vector3(-incoming.x, 0, -incoming.z) : forward;
    if (toward.lengthSq() === 0) toward.copy(forward);
    const left = frame.dirToWorld(1, 0, 0, new Vector3());
    if (plane) left.projectOnPlane(plane).normalize();
    for (const { hand, opening, position, sign } of hands) {
      // For a clap the fingers point back along the flight. For a rim
      // grab present the fingers toward the edge on that hand's side.
      const at = point(hand);
      const edge = aim.clone().addScaledVector(left, sign * (stretch ? -1 : 1) * DISC.radius);
      const along = kind === "pancake" || (!stretch && gripStyle === "parallel");
      const dir = along ? toward.clone() : edge.sub(at).setY(0);
      if (plane) {
        if (along) dir.copy(incoming).negate();
        else dir.copy(left).multiplyScalar(-sign);
      }
      if (dir.lengthSq() === 0) dir.copy(forward);
      const over = kind === "pancake" ? sign > 0 : high || kind === "sky";
      const palm = plane?.clone() ?? new Vector3(0, 1, 0);
      if (over) palm.negate();
      const request = offers?.[sign].facing ?? frameQuat(dir, palm, new Quaternion());
      // The arm pole can roll as the elbow bends. Keep palm directions
      // in field space throughout the controller's reach transition.
      const grip = new Quaternion().slerpQuaternions(opening, request, catching.w);
      hand.quaternion.copy(hand.parent.getWorldQuaternion(new Quaternion())).invert().multiply(grip);
      hand.updateWorldMatrix(true, true);
      position.set(0, 1, 0).applyQuaternion(grip).add(at);
    }
    ik.update();
    for (const { hand, index } of hands) {
      const inverse = new Quaternion().fromArray(kine.invBindQ, index * 4);
      pose.setQuat(index, inverse.multiply(hand.quaternion));
    }
    kine.fk(pose);
    kine.commit(pose);
    for (const { side, bend } of hands) {
      const angle = wristBend(rig, side);
      if (!(angle <= bend))
        return { kind: "Wrist outside catch range", side, angle, bend };
    }
  };
  // A missed reception returns to the hand on the current stride.
  offer.follow = () => {
    for (const { hand, opening } of hands) hand.getWorldQuaternion(opening);
  };
  return offer;
}
