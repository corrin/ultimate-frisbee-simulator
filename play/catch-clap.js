import { MathUtils, Quaternion, Vector3 } from "three";
import { frameQuat } from "../upstream/disc/src/entities/anim/Kine.ts";
import { makeCatch, startCatch, stepCatch } from "../upstream/disc/src/entities/anim/Upper.ts";
import { DISC } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { openGrip } from "./catch-pincer.js";

// A clap has a second arm request. The hands start apart and move
// toward opposite faces on the receiver's signal. A missed clap can
// bring the hands into contact. Only the world can stop the free flight.
export function flatCatch(handle, order) {
  const { frame, catching } = handle;
  const { angle, spread, depth, above = "L" } = order;
  if (catching.kind !== "pancake" || ![angle, spread, depth].every(Number.isFinite) ||
      !["L", "R"].includes(above) || angle < -45 || angle > 90 || spread < 0 || spread > 1 || Math.abs(depth) > 1)
    throw Error("Invalid clap request");
  const motion = makeCatch(1);
  const knuckles = { 1: openGrip(handle, 1, true), "-1": openGrip(handle, -1, true) };
  const inward = MathUtils.degToRad(angle);
  return (aim, incoming, plane, dt, signal) => {
    if (signal && !motion.active) startCatch(motion, "pancake");
    if (motion.active) stepCatch(motion, dt);
    const height = MathUtils.lerp(DISC.radius, DISC.halfHeight, motion.w);
    const width = DISC.radius * (spread + 0.5 * (1 - motion.w));
    const up = plane ?? new Vector3(0, 1, 0);
    const line = incoming.clone().negate().projectOnPlane(up);
    if (!line.lengthSq()) throw Error("Clap needs an approach direction");
    line.normalize();
    const left = up.clone().cross(line);
    if (left.dot(frame.dirToWorld(1, 0, 0, new Vector3())) < 0) left.negate();
    const offers = {};
    for (const sign of [1, -1]) {
      const fingers = line.clone().multiplyScalar(Math.cos(inward))
        .addScaledVector(left, -sign * Math.sin(inward));
      const face = above === "L" ? sign : -sign;
      const facing = frameQuat(fingers, up.clone().multiplyScalar(-face), new Quaternion());
      const wrist = aim.clone().addScaledVector(up, height * face)
        .addScaledVector(line, depth * DISC.radius)
        .addScaledVector(left, width * sign)
        .sub(knuckles[sign].clone().applyQuaternion(facing));
      // The arm solver takes a disc centre, then applies its own
      // pancake offset to obtain the requested wrist position.
      const offset = frame.dirToWorld(0.015 * sign, 0.075 * sign, -0.055, new Vector3());
      offers[sign] = { target: wrist.sub(offset), facing };
    }
    return offers;
  };
}
