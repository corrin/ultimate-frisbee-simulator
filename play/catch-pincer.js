import { Quaternion, Vector3 } from "three";
import { B, Pose, frameQuat } from "../upstream/disc/src/entities/anim/Kine.ts";
import { poseHand } from "../upstream/disc/src/entities/anim/Upper.ts";
import { DISC } from "../upstream/disc/src/sim/DiscPhysics.ts";

// A rim catch aims the gap between the thumb and forefinger at
// the edge. A clap brings the knuckles over and under the plate.
export function openGrip(handle, sign, flat = false) {
  const { kine, detail, pose } = handle;
  const open = new Pose();
  open.copyFrom(pose);
  poseHand(open, sign, "open", detail);
  kine.fk(open);
  const side = sign > 0 ? "_L" : "_R";
  const position = (part) => kine.worldPos(B[part + side], new Vector3());
  const centre = flat ? position("middle01") : position("thumb03").lerp(position("index03"), 0.5);
  const gap = centre.sub(position("hand"))
    .applyQuaternion(kine.worldQuat(B["hand" + side], new Quaternion()).invert());
  kine.fk(pose);
  return gap;
}

export function pincer(handle, close) {
  const { frame, catching } = handle;
  if (!["sky", "scoop"].includes(catching.kind)) throw Error("Expected a two-handed rim attempt");
  const high = catching.kind === "sky";
  const pinches = { 1: openGrip(handle, 1), "-1": openGrip(handle, -1) };
  if (close && high) throw Error("Expected a low rim attempt");
  // Ask for two points on the arriving half of the rim. Azimuth is
  // measured from the leading edge. These are choices of grip.
  const slope = (high ? 60 : 45) * Math.PI / 180;
  const azimuth = (high || close ? 45 : 60) * Math.PI / 180;
  return (aim, incoming, normal) => {
    const up = normal ?? new Vector3(0, 1, 0);
    const forward = incoming?.clone().negate().projectOnPlane(up) ?? new Vector3();
    if (forward.lengthSq() < 1e-9) frame.dirToWorld(0, 0, 1, forward).projectOnPlane(up);
    forward.normalize();
    const left = up.clone().cross(forward);
    if (left.dot(frame.dirToWorld(1, 0, 0, new Vector3())) < 0) left.negate();
    const offers = {};
    for (const sign of [1, -1]) {
      const point = aim.clone().addScaledVector(left, sign * DISC.radius * Math.sin(azimuth))
        .addScaledVector(forward, -DISC.radius * Math.cos(azimuth));
      // Reach up and across on a high disc. On the scoop, turn the
      // palms in and point the fingers down along the incoming line.
      const fingers = (high ? left.clone().multiplyScalar(-sign) : forward.clone())
        .multiplyScalar(Math.cos(slope)).addScaledVector(up, (high ? 1 : -1) * Math.sin(slope));
      const palm = high ? forward : left.clone().multiplyScalar(-sign);
      if (close) palm.multiplyScalar(Math.sin(azimuth)).addScaledVector(forward, Math.cos(azimuth));
      const facing = frameQuat(fingers, palm, new Quaternion());
      const wrist = point.clone().sub(pinches[sign].clone().applyQuaternion(facing));
      // Upper.poseCatch takes a disc centre and adds gripOffset in the runner's frame.
      const offset = high ? frame.dirToWorld(sign * 0.115, -0.055, -0.045, new Vector3())
        : frame.dirToWorld(sign * 0.105, -0.085, -0.030, new Vector3());
      offers[sign] = { target: wrist.sub(offset), facing };
    }
    return offers;
  };
}
