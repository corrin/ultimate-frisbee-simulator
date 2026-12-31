import { MathUtils } from "three";
import { discNormal } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { releaseReadings } from "./observed-flight.js";

// The rig supplies the held plane. Neither the hand's centre velocity nor
// a throw command measures the disc's exit velocity or axial spin.
export function launchPass(disc, request, grip, keepPlane = false) {
  if (!grip) {
    if (keepPlane) throw Error("Missing throwing grip");
    disc.release(request);
    return;
  }
  const { id, pos, normal, velocity } = grip;
  if (!pos.equals(request.from) || !(normal.lengthSq() > 0))
    throw Error("Invalid throwing grip");
  disc.hold(id, pos, normal);
  const held = disc.state.orient.clone();
  const before = discNormal(disc.state);
  disc.release(request);
  // DiscPhysics stores spin about body +Z. Only the initial plate
  // orientation comes from hold(). Flight integrates the entire state.
  if (keepPlane) {
    disc.state.orient.copy(held);
    releaseReadings(disc.state, disc.wind);
  }
  const after = discNormal(disc.state);
  if (!disc.state.pos.equals(pos))
    throw Error("Disc left the hand at an offset");
  return {
    ...(grip.gripReview && { gripReview: grip.gripReview }),
    plane: keepPlane ? "held" : "command",
    normalChange: before.equals(after)
      ? 0
      : MathUtils.radToDeg(before.angleTo(after)),
    handSpeed: velocity?.length(),
    exitSpeed: disc.state.vel.length(),
    velocityChange: velocity?.distanceTo(disc.state.vel),
    spin: disc.state.omega.z,
  };
}

export function releaseReview(attempt, at = Infinity) {
  if (!attempt || attempt.t > at || attempt.blocked) return;
  const { handoff } = attempt;
  if (!handoff) return "body-centre launch";
  if (handoff.gripReview) return handoff.gripReview;
  if (handoff.normalChange > 0) return "disc angle jumps at release";
  return "unverified release speed and spin";
}
