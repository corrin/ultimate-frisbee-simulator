import { csvFormat } from "d3";
import { writeFileSync } from "node:fs";
import { Matrix4, Vector3 } from "three";
import pace from "../examples/pace.json" with { type: "json" };
import { enterCut } from "./cut-room.js";
import { turnRunner } from "./sweep-records.js";
import { runningLayer } from "./receive-stride.js";

const names = ["pelvis", "head", "upperArm_L", "upperArm_R", "hand_L", "hand_R", "foot_L", "foot_R"];
const field = new Matrix4();

export function markJoints(rig) {
  const pose = {};
  for (const joint of names) {
    const v = rig.bones[joint].getWorldPosition(new Vector3());
    pose[joint + "X"] = v.x;
    pose[joint + "Y"] = v.z;
    pose[joint + "Height"] = v.y;
  }
  return pose;
}

// D7 and O11 close twice on O12's pass. Keep the incoming stride and
// track requests identical, including the turn in the approach.
export async function checkMark(arms, hz, force, orders = pace[0].orders) {
  const layer = arms === "narrow" ? undefined : await runningLayer(arms);
  const rival = [7, 11].map((id) => orders.find((p) => p.id === id));
  if (rival[0]?.team !== 1 || rival[1]?.team !== 0 || ![120, 240].includes(hz) ||
      rival.some((o) => o.hz !== 20 || o.cuts.length !== 30))
    throw Error("Expected O11's route on the O12 high pass");
  const pair = [];
  const key = { arms, hz, force };
  const clock = [], steps = [];
  let first, closest = Infinity, near, at, minimum = Infinity, last;
  try {
    for (const p of rival) {
      const order = p.id === 7 ? { ...p, force } : p;
      pair.push(enterCut(order, p.runInTicks, hz, layer));
    }
    for (let tick = 0; tick <= hz * 1.5; tick++) {
      const t = tick / hz;
      if (!pair.every((a) => a.advance(tick))) throw Error("Broken O11 chase");
      const [a, b] = pair.map((r) => r.surface(tick));
      b.geometry.boundsTree = b;
      const from = {}, to = {};
      const gap = a.closestPointToGeometry(b.geometry, field, from, to).distance;
      if (gap < closest) { closest = gap; at = tick; }
      if (t >= 1.2 && gap < minimum) { minimum = gap; near = tick; }
      const poses = pair.map((p, i) => {
        const { rig } = p.rig;
        const id = rival[i].id;
        const conflict = p.rig.handConflict(tick, t, false, true, "verify");
        if (conflict) first ??= { tick, id, ...conflict };
        const pose = { ...key, tick, t, id, ...markJoints(rig) };
        if (t >= 1.2) clock.push(pose);
        return pose;
      });
      if (last && t >= 1.2) for (let i = 0; i < 2; i++)
        for (const side of ["L", "R"])
          steps.push(Math.hypot(...["X", "Y", "Height"].map((axis) =>
            poses[i]["hand_" + side + axis] - last[i]["hand_" + side + axis])));
      last = poses;
      if (!gap || first) break;
    }
    return { clock, summary: { ...key, first: first?.tick, id: first?.id, left: first?.left, right: first?.right,
      gap: closest, closest: at, tick: near, lateGap: near != null ? minimum : null,
      wrist: steps.length ? Math.max(...steps) : null, status: first?.kind ?? (closest === 0 ? "Contact" : "Separated") } };
  } finally {
    for (const runner of pair) runner.rig.dispose();
  }
}

if (import.meta.main && process.argv[2] === "--turn") {
  const trials = [], joints = [];
  for (const turn of [null, -200, -190, -180, -170, -160, -150, -140, -130, -120, -110, -100, -90]) {
    const orders = turnRunner(pace[0].orders, 11, turn);
    for (const hz of [120, 240]) {
      const { summary, clock } = await checkMark("swing", hz, 0, orders);
      trials.push({ turn, ...summary });
      joints.push(...clock.map((p) => ({ turn, ...p })));
      console.log(hz, turn, summary.status, summary.closest, summary.gap);
    }
  }
  writeFileSync("reports/mark-turn.csv", csvFormat(trials) + "\n");
  writeFileSync("reports/mark-turn-poses.csv", csvFormat(joints) + "\n");
} else if (import.meta.main) {
  const trials = [], joints = [];
  for (const name of ["swing", "stride", "narrow"]) for (const force of [0, -1, 1])
    for (const hz of [120, 240]) {
      const { summary, clock } = await checkMark(name, hz, force);
      trials.push(summary);
      joints.push(...clock);
      console.log(name, force, hz, summary.status, summary.closest, summary.gap, summary.first);
    }
  writeFileSync("reports/mark-run.csv", csvFormat(trials) + "\n");
  writeFileSync("reports/mark-run-poses.csv", csvFormat(joints) + "\n");
}
