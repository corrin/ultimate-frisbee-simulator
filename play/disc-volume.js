import { Box3, CylinderGeometry, Mesh, Quaternion } from "three";
import {
  createDiscState,
  DISC,
  renderQuaternion,
} from "../upstream/disc/src/sim/DiscPhysics.ts";

// Body contact, the sideline view and the ground check use the same rim.
export const plateGeometry = new CylinderGeometry(
  DISC.radius,
  DISC.radius,
  2 * DISC.halfHeight,
  64,
);
plateGeometry.computeBoundingSphere();
const plate = new Mesh(plateGeometry);
const bounds = new Box3();

// DiscPhysics resolves a skid at the flat plate height. An inclined disc
// can touch grass earlier. No catch or airborne start is legal there.
export function touchesGrass(state) {
  if (state.touchedGround) return true;
  if (state.pos.y - state.groundY > plateGeometry.boundingSphere.radius)
    return false;
  plate.position.copy(state.pos);
  renderQuaternion(state, plate.quaternion);
  return bounds.setFromObject(plate, true).min.y <= state.groundY;
}

if (import.meta.main) {
  const body = plateGeometry
    .clone()
    .applyQuaternion(renderQuaternion(createDiscState(), new Quaternion()));
  console.log(JSON.stringify(Array.from(body.getAttribute("position").array)));
}
