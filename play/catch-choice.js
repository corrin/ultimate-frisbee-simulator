import { B, Pose } from "../upstream/disc/src/entities/anim/Kine.ts";
import { poseCatch, startCatch } from "../upstream/disc/src/entities/anim/Upper.ts";
import { Vector3 } from "three";
import { GAIT_MIN_SPEED } from "../upstream/disc/src/sim/move/Gait.ts";
import { flatCatch } from "./catch-clap.js";
import { clapSignal } from "./receive-orders.js";
import { pincer } from "./catch-pincer.js";
import { presentHands, receivingJoints } from "./catch-wrists.js";
import { measureBody } from "../upstream/disc/src/entities/rig/Skeleton.ts";
import { DISC } from "../upstream/disc/src/sim/DiscPhysics.ts";

export const techniques = {
  pancake: "Clap catch",
  sky: "High two-handed rim catch",
  scoop: "Low two-handed rim catch",
  rim: "One-handed stretch",
  trail: "One-handed trailing grab",
};

// USA Ultimate uses the waist and chin to describe the clap window.
// Follow the posed spine and head when the receiver crouches or jumps.
function height(rig, bone, y) {
  const joint = rig.bones[bone];
  const inverse = rig.skeleton.boneInverses[rig.skeleton.bones.indexOf(joint)];
  return joint.localToWorld(new Vector3(0, y, 0).applyMatrix4(inverse)).y;
}

function settled({ loco }) {
  return loco.vel.length() < GAIT_MIN_SPEED && loco.state !== "jump" && !loco.air.airborne;
}

export function catchWindow(handle, aim) {
  const { rig, frame } = handle;
  const { waistY, chinY } = measureBody(rig.params);
  const waist = height(rig, "spine01", waistY);
  const chin = height(rig, "head", chinY);
  const { upperArm, foreArm, hand } = rig.measure;
  const span = upperArm + foreArm + hand + DISC.radius;
  const local = (v) => {
    const out = new Vector3();
    frame.toLocal(v.x, v.y, v.z, out);
    return out;
  };
  const left = rig.bones.upperArm_L.getWorldPosition(new Vector3());
  const right = rig.bones.upperArm_R.getWorldPosition(new Vector3());
  const lateral = local(aim).x;
  const across = left.clone().sub(right).setY(0).normalize();
  const ahead = across.clone().cross(new Vector3(0, 1, 0));
  const centre = left.clone().lerp(right, 0.5);
  const forward = aim.clone().sub(centre).dot(ahead);
  const width = Math.max(...[left, right].map((p) => Math.abs(aim.clone().sub(p).dot(across))));
  const wide = Math.max(Math.abs(lateral - local(left).x), Math.abs(lateral - local(right).x));
  const a = left.distanceTo(aim), b = right.distanceTo(aim);
  if (![waist, chin, span, wide, a, b, width, forward].every(Number.isFinite) || span <= 0)
    throw Error("Invalid catch request");
  // A distant point ahead can be the intended end of a cut or jump.
  // From a standstill, even a centred throw may call for a stretch.
  // Arm length is a choice cue, never a contact test.
  const still = settled(handle);
  const stretch = width > span || ((still || Math.min(a, b) <= span) && Math.max(a, b) > span);
  const heightChoice = aim.y > chin ? "sky" : aim.y < waist ? "scoop" : "pancake";
  const kind = stretch ? (forward < 0 ? "trail" : "rim") : heightChoice;
  return { kind, waist, chin, span, wide, left: a, right: b, width, forward };
}

// Both arms share one athlete, gait, gaze and reach clock. A clap
// addresses two points inside the rim, with opposite palm directions.
function receivingArms(handle) {
  const { pose, kine, frame, rig } = handle;
  const right = [];
  rig.bones.clavicle_R.traverse(({ name }) => {
    if (Number.isInteger(B[name])) right.push(B[name]);
  });
  const other = new Pose();
  return ({ aim, incoming, halfWidth, plane }, offers, catching) => {
    const reach = (layer, sign) => {
      const target = frame.dirToWorld(sign * halfWidth, 0, 0, new Vector3());
      if (plane) target.projectOnPlane(plane).setLength(halfWidth);
      target.add(aim);
      kine.fk(layer);
      poseCatch(catching, kine, layer, frame, offers?.[sign].target ?? target, incoming, handle.detail);
    };
    other.copyFrom(pose);
    reach(other, -1);
    reach(pose, 1);
    pose.blendMask(other, right, 1);
  };
}

// Sliding a wrist from the running pose to the disc can take the elbow
// through a half-turn in one step. Ask for the full catching posture,
// then let the rig blend the joints on Upper's reach and withdrawal clock.
function approachGrip(handle) {
  const { rig, pose } = handle;
  const solve = receivingJoints(handle, settled(handle));
  const mask = [];
  for (const side of ["L", "R"]) rig.bones["clavicle_" + side].traverse(({ name }) => {
    if (Number.isInteger(B[name])) mask.push(B[name]);
  });
  const from = new Pose(), to = new Pose();
  return {
    start() { from.copyFrom(pose); },
    apply(weight) {
      solve();
      to.copyFrom(pose);
      pose.copyFrom(from);
      pose.blendMask(to, mask, weight);
    },
  };
}

// A bid holds the selected grip, while later sightings can move the
// target. Only the player's own motor has access to these instructions.
export function catchControl(handle, onRun = false) {
  const { catching } = handle;
  let pair, arms, bid, hands, pinch, blend;
  return {
    request(aim, incoming, technique, target = "standard", plane, grip, plate, clap) {
      if (grip !== undefined && (!["edges", "paired", "parallel"].includes(grip) || target !== "standard"))
        throw Error("Invalid two-hand address");
      for (const normal of [plane, plate])
        if (normal !== undefined && (!normal?.isVector3 || !(Math.abs(normal.lengthSq() - 1) < 1e-6) ||
            !(normal.y > 0) || !(incoming?.lengthSq() > 0) || !["standard", "close"].includes(target)))
          throw Error("Invalid grip plane");
      if (!["standard", "centre", "open", "close"].includes(target))
        throw Error("Unknown catch target");
      if (![aim.x, aim.y, aim.z, ...(incoming?.toArray() ?? [])].every(Number.isFinite))
        throw Error("Invalid catch request");
      const opening = catching.active && bid && (!technique || technique === catching.kind) &&
        target === bid.target && grip === bid.grip ? this.opening : catchWindow(handle, aim);
      const kind = technique ?? (catching.active ? catching.kind : opening.kind);
      if (!Object.hasOwn(techniques, kind)) throw Error("Unknown catch technique");
      const begin = !catching.active || catching.kind !== kind || target !== bid?.target || grip !== bid?.grip;
      const automatic = target === "standard" && grip === undefined;
      if (kind !== "pancake") clap = undefined;
      else if (!clap && automatic) {
        // With a sighting alone the receiver presents straight ahead
        // and signals the clap as soon as the arms have opened.
        clap = clapSignal(!begin && catching.w >= 1);
        incoming ??= handle.frame.dirToWorld(0, 0, -1, new Vector3());
      }
      if (clap && (grip || target !== "standard" || !incoming || typeof clap.close !== "boolean" ||
          !["plane", "plate"].includes(clap.guide)))
        throw Error("Expected an automatic two-palm catch");
      if (!begin && ["angle", "spread", "depth", "above", "guide"].some((k) => clap?.[k] !== bid?.clap?.[k]))
        throw Error("Changed clap grip during the reach");
      if (clap?.guide === "plate" && plate) plane = plate;
      const single = kind === "rim" || kind === "trail";
      const rimBid = (kind === "sky" || kind === "scoop") && grip === undefined &&
        (target === "standard" || target === "close");
      if (target === "close" && kind !== "scoop") throw Error("Expected a low rim attempt");
      // The descending rim reaches the scoop before the centre of the disc.
      // Keep the pitch on the scoop even when the high gesture follows the path.
      if (rimBid && kind === "scoop" && plate !== undefined) plane = plate;
      if (single && (onRun || automatic)) {
        // The moving approach poses both arms before the reach. A single
        // hand uses the same finished jump and the other arm keeps it.
        if (handle.reachPos) handle.releaseReach();
        if (begin) startCatch(catching, kind, opening.left <= opening.right ? 1 : -1);
        pair = { aim, incoming, single: true };
      } else if (single || target === "centre" || grip === "paired" || grip === "parallel") {
        pair = undefined;
        if (begin && single && !technique)
          startCatch(catching, kind, opening.left <= opening.right ? 1 : -1);
        handle.reachFor(aim, incoming, kind);
      } else {
        if (handle.reachPos) handle.releaseReach();
        if (!catching.active || catching.kind !== kind) startCatch(catching, kind);
        arms ??= receivingArms(handle);
        const inner = kind === "pancake";
        pair = { aim, incoming, plane, halfWidth: DISC.radius * (inner ? 0.5 : 1) };
      }
      // A stretch has only one hand. Aim it at the near edge instead of
      // pointing the fingers across the flight toward a second hand.
      bid = { aim, incoming, target, grip, clap, plane: single ? undefined : plane };
      if (begin) {
        this.opening = opening;
        blend = automatic || target === "close" ? approachGrip(handle) : undefined;
        hands = target === "standard" || rimBid ? presentHands(handle, aim, grip) : undefined;
        pinch = rimBid ? pincer(handle, target === "close") : clap ? flatCatch(handle, clap) : undefined;
      }
    },
    pose(dt) {
      this.blocked = undefined;
      if (bid && !catching.active && catching.w) hands?.follow();
      if (!bid || !catching.w || (!catching.active && !onRun)) return;
      const offers = pinch?.(bid.aim, bid.incoming, bid.plane, dt, bid.clap?.close);
      if (pair) {
        const { pose, kine, frame, detail } = handle;
        blend?.start();
        const intent = blend ? { ...catching, w: 1 } : catching;
        if (pair.single) {
          kine.fk(pose);
          poseCatch(intent, kine, pose, frame, pair.aim, pair.incoming, detail);
        } else arms(pair, offers, intent);
        blend?.apply(catching.w);
        kine.fk(pose);
        kine.commit(pose);
      }
      this.blocked = hands?.(bid.aim, bid.incoming, bid.plane, offers);
    },
    release() {
      if (pair || handle.reachPos) handle.releaseReach();
      this.opening = this.blocked = undefined;
      // Upper.stepCatch fades the last reach for 0.22 s after release.
      if (!onRun || !catching.w) pair = bid = hands = pinch = blend = undefined;
    },
  };
}
