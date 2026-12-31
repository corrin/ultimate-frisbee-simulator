import { readFileSync, writeFileSync } from "node:fs";
import { csvFormat, least, max, maxIndex } from "d3";
import { Box3, Vector3 } from "three";
import opening from "../examples/opening.json" with { type: "json" };
import { referenceReceiver } from "./rehearse.js";
import { highPass } from "./sky.js";
import { surfaceReview } from "./check-airborne-contact.js";
import { gripGap } from "./reception-gap.js";
import { arrivalBracket } from "./receive-orders.js";

// The top of the head on film cannot be compared to the neck pivot.
// Use the rendered crown and the extent of each boot on this same rig.
export function regions({ position, skin, joints }) {
  const sets = { head: [], shoeL: [], shoeR: [] };
  for (let v = 0; v < position.count; v++) {
    const k = maxIndex([0, 1, 2, 3], (i) => skin.skinWeight.getComponent(v, i));
    const label = joints[skin.skinIndex.getComponent(v, k)];
    if (label === "head") sets.head.push(v);
    if (/^(toe|foot)_[LR]$/.test(label)) sets["shoe" + label.at(-1)].push(v);
  }
  if (Object.values(sets).some((s) => !s.length)) throw Error("Missing crown or shoes");
  return sets;
}

function landmarks(state, skin, sets) {
  const body = state.landmarks.get(9);
  const points = {
    head: body.head, hips: body.thigh_L.map((v, i) => (v + body.thigh_R[i]) / 2),
    handL: body.hand_L, handR: body.hand_R, ankleL: body.foot_L, ankleR: body.foot_R,
    crown: new Vector3().fromBufferAttribute(skin,
      sets.head[maxIndex(sets.head, (i) => skin.getY(i))]).toArray(),
  };
  for (const key of ["shoeL", "shoeR"]) {
    const boot = new Box3().setFromPoints(sets[key].map((i) =>
      new Vector3().fromBufferAttribute(skin, i)));
    points[key] = boot.getCenter(new Vector3()).toArray();
    points[key + "Low"] = boot.min.y;
  }
  return points;
}

export async function watchRise(plan, hz, route) {
  const { jumpAt } = plan.reception;
  const key = { route, jumpAt: jumpAt ?? null, hz };
  const run = await referenceReceiver(plan, {
    hz, inspectBody: true, inspectJump: true, inspectSurfaces: [9],
  });
  if (run.decisions.length || run.contact || run.ground !== undefined)
    throw Error("Expected one scripted receiver in the air drill");
  const firstStop = run.shift?.t ?? run.touch?.t ?? Infinity;
  const safe = run.history.filter((f) => f.t < firstStop);
  const sets = regions(run.surfaces[0].bodies[0]);
  const poses = safe.map((state, i) => {
    const p = state.players[0];
    const a = run.jumps[i][0];
    const marks = landmarks(state, run.surfaces[i].bodies[0].position, sets);
    const row = { ...key, tick: i, t: state.t, x: p.x, y: p.y, vx: p.vx, vy: p.vy,
      lift: a.lift, vertical: a.vertical, airborne: a.airborne, wrist: a.wristGap };
    for (const [part, position] of Object.entries(marks)) {
      if (!Array.isArray(position)) {
        row[part] = position;
        continue;
      }
      [row[part + "X"], row[part + "Height"], row[part + "Y"]] = position;
    }
    return row;
  });
  const end = run.history.at(-1);
  const info = { clip: 2, pass: 4, frame: plan.frame };
  const final = surfaceReview({ ...run, history: [end], surfaces: [run.surfaces.at(-1)] },
    info, [9], "O12", hz, route).clock[0];
  const [start, last] = arrivalBracket(plan);
  const grip = gripGap(end, 9);
  const { x, y, vx, vy } = poses[0];
  const [sx, sy, svx, svy] = plan.orders.find((q) => q.id === 9).start;
  const air = poses.filter((q) => q.airborne);
  const near = least(poses, (p) => p.wrist);
  const summary = {
    ...key, x, y, vx, vy, opening: Math.hypot(x - sx, y - sy),
    velocity: Math.hypot(vx - svx, vy - svy),
    takeoff: air[0]?.t, airChange: max(air, (q) => Math.hypot(q.vx - air[0].vx, q.vy - air[0].vy)),
    through: poses.at(-1).t, stop: run.shift?.kind ?? (run.touch && "Possible touch"),
    at: end.t, arrival: !!run.touch && end.t >= start && end.t <= last,
    near: near.wrist, when: near.t,
    endWrist: Math.min(grip.rightWrist, grip.leftWrist), endPlate: final.distance,
    intersection: final.intersect, parts: final.joint, anchorShift: grip.gap,
  };
  return { poses, summary };
}

if (import.meta.main) {
  const orders = JSON.parse(readFileSync("reports/sky-cuts.json", "utf8"));
  const cases = [], motion = [];
  for (const choice of orders) for (const route of ["track", "crown"]) {
    const plan = highPass(opening[0], route, choice);
    for (const hz of [120, 240]) {
      const { poses, summary } = await watchRise(plan, hz, route);
      cases.push(summary);
      motion.push(...poses);
      console.log(route, hz, choice.jumpAt, summary.takeoff, summary.stop, summary.at,
        summary.near, summary.endPlate, summary.parts);
    }
  }
  writeFileSync("reports/sky-play.csv", csvFormat(cases) + "\n");
  writeFileSync("reports/sky-motion.csv", csvFormat(motion) + "\n");
}
