import { GAIT_MIN_SPEED } from "../upstream/disc/src/sim/move/Gait.ts";
import { DISC } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { Matrix4, Object3D, Vector3 } from "three";

export const GRIP_REVIEW = "Hand through disc";

// Work in the mount's coordinates. A triangle bound entirely to this
// wrist stays there for the whole carry. Inside the central half-radius
// any edge from below to above the disc must pass through its top sheet,
// even for a hollow disc. Absence of such an edge cannot establish a grip.
export function gripConflict(mesh, plate) {
  const hand = mesh.skeleton.bones.indexOf(plate.parent);
  const { index, attributes: { position, skinWeight, skinIndex } } = mesh.geometry;
  if (hand < 0 || !index || !position || !skinWeight || !skinIndex)
    throw Error("Missing throwing-hand surface");
  const local = new Matrix4().copy(plate.matrix).invert()
    .multiply(mesh.skeleton.boneInverses[hand]).multiply(mesh.bindMatrix);
  const palm = new Map();
  for (let i = 0; i < position.count; i++) {
    if (skinIndex.getX(i) !== hand || skinWeight.getX(i) !== 1) continue;
    const point = new Vector3().fromBufferAttribute(position, i).applyMatrix4(local);
    if (Math.hypot(point.x, point.y) < DISC.radius / 2) palm.set(i, point);
  }
  for (let i = 0; i < index.count; i += 3) {
    if (!palm.has(index.getX(i))) continue;
    const vertices = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const points = vertices.map((v) => palm.get(v));
    if (points.includes(undefined)) continue;
    const lower = points.findIndex((p) => p.z < -DISC.halfHeight);
    const upper = points.findIndex((p) => p.z > DISC.halfHeight);
    if (lower < 0 || upper < 0) continue;
    const a = points[lower], b = points[upper];
    return {
      kind: GRIP_REVIEW, hand: plate.parent.name, face: i / 3,
      edge: [vertices[lower], vertices[upper]], low: a.z, high: b.z,
      radius: Math.max(Math.hypot(a.x, a.y), Math.hypot(b.x, b.y)),
    };
  }
}

// Upper.discInHand can reverse the face and its 14 mm offset when the thumb
// crosses the rig's midline. A held disc stays on one side of the hand.
export function seatDisc(anim, id) {
  const actor = anim.get(id);
  const plate = new Object3D(),
    normal = new Vector3();
  if (!actor || !anim.discAnchor(id, plate.position, normal))
    throw Error("Cannot seat the disc without a throwing hand");
  plate.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), normal.normalize());
  const hand =
    actor.handed === -1 ? actor.rig.bones.hand_R : actor.rig.bones.hand_L;
  hand.attach(plate);
  plate.userData.conflict = gripConflict(actor.rig.skinnedMesh, plate);
  return plate;
}

// The tucked and extended carries switch at the running boundary.
// Keep that loss of continuity for the possession, including commands
// evaluated after the motor steps and before the rig samples the release.
export function watchCarry(actor) {
  let previous, moving, fault;
  return {
    observe(t, point) {
      const current = actor.feet.wasMoving;
      if (previous && moving !== current && !fault) {
        fault = { id: actor.id, t, run: current, gap: previous.distanceTo(point) };
      }
      previous = point.clone();
      moving = current;
      return fault;
    },
    blocked() {
      const { x, z } = actor.loco.vel;
      const running = Math.hypot(x, z) >= GAIT_MIN_SPEED;
      if (fault || (previous && moving !== running))
        return "Review carry transition";
    },
  };
}
