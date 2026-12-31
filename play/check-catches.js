import { writeFileSync } from "node:fs";
import { csvFormat, range } from "d3";
import { isDeepStrictEqual } from "node:util";
import { sweepReview, withIPC } from "./check-sweeps.js";
import { Quaternion, Vector3 } from "three";
import { attemptedCatch, receiveAt, receivingStation, stations } from "./catch-drill.js";
import { discToHands } from "./catch-hands.js";
import { randomBodyParams } from "../upstream/disc/src/entities/PlayerRig.ts";
import { Rng } from "../upstream/disc/src/sim/Rng.ts";
import { laneRig, poseRunner } from "./lane-rig.js";
import { surfaceReview } from "./check-airborne-contact.js";

// A target point alone cannot expose a half-turn about the arm's axis.
// Compare the actual local rotations through the first disputed tick.
export function catchTurns(rig, poses, id) {
  const a = new Quaternion(), b = new Quaternion();
  const parts = rig.skeleton.bones.map(({ name }, i) => ({ name, index: i * 4 }))
    .filter(({ name }) => /^(upperArm|foreArm|hand)_[LR]$/.test(name));
  if (parts.length !== 6 || poses.length < 2) throw Error("Incomplete arms on the bid");
  const peak = { turn: -1, turnJoint: null, turnTick: null, forearmTurn: 0 };
  for (let tick = 1; tick < poses.length; tick++) {
    const before = poses[tick - 1].get(id).rotations;
    const after = poses[tick].get(id).rotations;
    for (const { name, index } of parts) {
      const angle = a.fromArray(before, index).normalize().angleTo(b.fromArray(after, index).normalize());
      if (!Number.isFinite(angle)) throw Error("Missing catch rotation");
      if (name.startsWith("foreArm")) peak.forearmTurn = Math.max(peak.forearmTurn, angle);
      if (angle > peak.turn) Object.assign(peak, { turn: angle, turnJoint: name, turnTick: tick });
    }
  }
  return peak;
}

// The rendered hand's local +Z points through the palm. Heights compare
// wrists with the requested crossing, thumb tips with index tips.
export function catchPosture(player, pose, target, frame, skin, poses) {
  const rig = laneRig(player);
  try {
    poseRunner(rig, pose);
    rig.root.updateMatrixWorld(true);
    const [leftGap, rightGap] = discToHands(rig.skinnedMesh)({ attributes: { position: skin.position } }, frame);
    const normal = new Vector3(0, 1, 0).applyQuaternion(new Quaternion(...frame.rim));
    if (normal.y < 0) normal.negate();
    const centre = new Vector3(...frame.disc);
    const result = { leftGap, rightGap, ...(poses && catchTurns(rig, poses, player.id)) };
    for (const side of ["L", "R"]) {
      const hand = rig.bones["hand_" + side];
      const at = (name) => rig.bones[name + "_" + side].getWorldPosition(new Vector3());
      const wrist = at("hand");
      result["above" + side] = wrist.y - target.y;
      result["palm" + side] = hand.getWorldDirection(new Vector3()).y;
      result["thumb" + side] = at("thumb03").y - at("index03").y;
      result["reach" + side] = wrist.distanceTo(target);
      for (const finger of ["thumb", "index", "middle"])
        result[finger + "Plane" + side] = at(finger + "03").sub(centre).dot(normal);
    }
    return result;
  } finally {
    rig.dispose();
  }
}

// Use the roster seed convention from disc's Players. Keep each
// player's other proportions the same as in the team replay.
export function rosterHeight(id) {
  return randomBodyParams(new Rng(340).fork(id * 7919 + 13)).height;
}

export async function catchTrial(name, id, hz, exchange, heights = false) {
  const station = receivingStation(name, id);
  if (heights) station.player.stature = rosterHeight(id);
  const moving = exchange && sweepReview(exchange, true, true);
  const run = await receiveAt(station, hz, { inspectSurfaces: true, review: moving });
  if (heights && run.lineup[0].attr.height !== station.player.stature)
    throw Error("The run-in used a different height");
  const bid = attemptedCatch(station, hz, run);
  const end = run.history[bid.tick];
  const review = surfaceReview(
    { ...run, history: [end] }, station.source, [id], "O10 second pass", hz, "receiving drill",
  ).clock[0];
  if (review.t !== end.t) throw Error("Wrong crossing for this bid");
  const row = {
    name, ...bid, stature: run.lineup[0].attr.height,
    ...catchPosture(run.lineup[0], run.poses[bid.tick].get(id), new Vector3(...station.reach),
      end, run.surfaces.at(-1).bodies[0], run.poses),
    intersection: review.intersect, distance: review.distance, parts: review.joint,
  };
  if (!exchange) return row;
  const usual = await receiveAt(station, hz);
  const matched = Math.min(usual.history.length, run.history.length);
  for (let i = 0; i < matched; i++)
    if (!isDeepStrictEqual(usual.history[i], run.history[i]) ||
        !isDeepStrictEqual(usual.poses[i], run.poses[i]))
      throw Error("Moving rim trial changed the approach at tick " + i);
  return {
    summary: { ...row, stopAt: run.touch?.t ?? null, sphereAt: usual.touch?.t ?? null, matched },
    run,
  };
}

if (import.meta.main && process.argv[2] === "--rim") {
  const [, , , name, rate] = process.argv;
  await withIPC(async (exchange) => {
    const { summary } = await catchTrial(name, 9, +rate, exchange);
    return { summary, players: [], clock: [] };
  });
} else if (import.meta.main) {
  const heights = process.argv[2] === "--heights";
  const rows = [];
  for (const id of range(1, 15)) {
    for (const name of Object.keys(stations))
      for (const hz of [120, 240]) rows.push(await catchTrial(name, id, hz, null, heights));
    console.log("Receiving stations checked", id, rows.length);
  }
  writeFileSync(heights ? "reports/catch-heights.csv" : "reports/catch-stations.csv", csvFormat(rows) + "\n");
}
