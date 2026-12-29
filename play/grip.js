import { Object3D, Vector3 } from "three";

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
  return plate;
}
