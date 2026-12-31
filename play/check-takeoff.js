import { writeFileSync } from "node:fs";
import { csvFormat, greatest, min } from "d3";
import { Quaternion, Vector3 } from "three";
import { laneRig } from "./lane-rig.js";
import { referenceReceiver } from "./rehearse.js";
import { surfacePlan } from "./sweep-records.js";

const parts = ["thigh", "shin", "foot", "hand"];
const incoming = ["pincer", "pincer-feet"];

// Look for a half-turn in the takeoff even when the ankle follows the
// ground track. The pose's shin rotations are relative to the thighs.
export async function checkTakeoff(source, hz, animator, ticks, trace) {
  const plan = surfacePlan(source);
  plan.catchRun = animator;
  plan.orders.find((p) => p.id === 9).runInTicks = ticks;
  const run = await referenceReceiver(plan, { hz, inspectJump: true, inspectBody: true, bake: true });
  if (!run.reference || run.decisions.length || run.contact || run.ground !== undefined ||
      run.history.length !== run.poses.length || run.history.length !== run.jumps.length)
    throw Error("Incomplete isolated O9 approach");
  const rig = laneRig(run.lineup[0]);
  const order = rig.skeleton.bones.map((b) => b.name);
  rig.dispose();
  const choices = { source, hz, animator, ticks };
  const rows = [];
  const a = new Quaternion(), b = new Quaternion();
  const point = new Vector3(), other = new Vector3();
  for (let tick = 1; tick < run.history.length; tick++) {
    const last = run.history[tick - 1].landmarks.get(9);
    const here = run.history[tick].landmarks.get(9);
    const [prior, pose] = [run.poses[tick - 1], run.poses[tick]].map((p) => p.get(9).rotations);
    for (const side of ["L", "R"]) {
      const row = { tick, side, t: tick / hz, air: run.jumps[tick][0].airborne };
      for (const part of parts) {
        const name = part + "_" + side;
        const index = 4 * order.indexOf(name);
        if (index < 0 || pose.length !== order.length * 4) throw Error("Missing O9 bone");
        row[part] = point.fromArray(here[name]).distanceTo(other.fromArray(last[name]));
        row[part + "Angle"] = a.fromArray(prior, index).normalize()
          .angleTo(b.fromArray(pose, index).normalize());
        if (![row[part], row[part + "Angle"]].every(Number.isFinite))
          throw Error("Invalid O9 step");
      }
      row.height = here["foot_" + side][1];
      rows.push(row);
      if (trace && row.t >= 1.1 && row.t <= 1.32) trace.push({ ...choices, ...row });
    }
  }
  const end = run.jumps.at(-1)[0];
  const result = {
    ...choices, turnJoint: run.turnFault?.joint, turnAt: run.turnFault?.t, stop: run.shift?.kind ?? (run.touch ? "warning" : "clear"),
    through: run.history.at(-1).t, technique: end.technique, hands: end.hands,
    low: min(rows, (q) => q.height),
  };
  for (const key of parts.flatMap((p) => [p, p + "Angle"])) {
    const at = greatest(rows, (q) => q[key]);
    result[key] = at[key];
    result[key + "Tick"] = at.tick;
    result[key + "Side"] = at.side;
  }
  return result;
}

if (import.meta.main) {
  const rows = [], trace = [];
  const methods = ["watchBody", "takeoff", "two", "fabrik", "ccd"];
  for (let ticks = 180; ticks <= 243; ticks++) {
    for (const method of ticks === 180 ? methods : methods.slice(0, 2))
      for (const source of incoming) for (const hz of [120, 240])
        rows.push(await checkTakeoff(source, hz, method, ticks, ticks === 180 ? trace : null));
    console.log(ticks, rows.length);
  }
  writeFileSync("reports/catch-takeoff.csv", csvFormat(rows) + "\n");
  writeFileSync("reports/catch-takeoff-steps.csv", csvFormat(trace) + "\n");
}
