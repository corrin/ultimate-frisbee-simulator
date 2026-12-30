import { MathUtils, Vector3 } from "three";
import { DiscRuntime } from "../upstream/disc/src/sim/DiscRuntime.ts";
import { discNormal } from "../upstream/disc/src/sim/DiscPhysics.ts";

const vector = (a) => new Vector3().fromArray(a);

// GameSystem.carryFromRig uses the throwing hand anchor immediately upon
// onCaught. Probe it on a separate disc. The phase turns the graphics about
// the normal and has no effect on the centre or the plane.
export function gripGap(frame, id) {
  const player = frame.landmarks?.get(id);
  if (!player) throw Error("Missing player grip for the handoff");
  const held = new DiscRuntime();
  held.hold(id, vector(player.grip), vector(player.normal).normalize(), frame.t * 0.6);
  const { state } = held;
  const centre = vector(frame.disc);
  return {
    t: frame.t, id, hand: player.hand, gap: centre.distanceTo(state.pos),
    normalAngle: MathUtils.radToDeg(vector(frame.normal).angleTo(discNormal(state))),
    incomingSpeed: vector(frame.discVelocity).length(),
    spin: frame.omega[2], heldSpeed: state.vel.length(), heldSpin: state.omega.z,
    rightWrist: centre.distanceTo(vector(player.hand_R)),
    leftWrist: centre.distanceTo(vector(player.hand_L)),
    x: centre.x, y: centre.z, height: centre.y,
    gripX: state.pos.x, gripY: state.pos.z, gripHeight: state.pos.y,
  };
}
