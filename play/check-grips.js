import { writeFileSync } from "node:fs";
import { csvFormat, cross } from "d3";
import { crossings, viableOrders } from "./receive-grid.js";
import registered from "../examples/registered.json" with { type: "json" };
import { arrivalBracket, receiveOrder } from "./receive-orders.js";
import { referencePass, referenceReceiver } from "./rehearse.js";
import { comparison } from "./check-whole.js";
import { surfaceReview } from "./check-airborne-contact.js";
import { gripGap } from "./reception-gap.js";

async function grips(plan, hz) {
  const { clip, number: pass } = plan;
  const run = await referencePass(plan, { hz, inspectBody: true });
  const thrower = comparison(plan).track.find((p) => p.t >= 0).holder;
  const rows = [{ clip, pass, hz, at: "airborne start", ...gripGap(run.history[0], thrower) }];
  for (const receiver of run.touch?.ids ?? [])
    rows.push({ clip, pass, hz, at: "possible touch", ...gripGap(run.history.at(-1), receiver) });
  return rows;
}

async function alternatives(plan, hz, steps = false) {
  const { clip, number: pass, frame, reception: { id } } = plan;
  const [first, last] = arrivalBracket(plan);
  const times = crossings(plan, steps);
  const shapes = steps ? [undefined] : [undefined, "pancake", "rim", "scoop", "sky", "trail"];
  const rows = [];
  for (const [aim, lead, turn, kind] of cross(times, [0.05, 0.15, 0.25], [false, true], shapes)) {
    const reception = { ...receiveOrder(plan, id, aim, lead, turn), kind };
    const run = await referenceReceiver({ ...plan, reception }, {
      hz, inspectBody: true, inspectJump: true, inspectSurfaces: [id], finalSurfaceOnly: true,
    });
    const end = run.history.at(-1);
    const trial = surfaceReview(
      { ...run, history: [end] }, { clip, pass, frame }, [id], "single launch", hz, "reach",
    ).clock[0];
    const bid = run.jumps.flat().find((p) => p.technique);
    const row = {
      clip, pass, hz, aim, lead, turn, kind: kind ?? "auto", technique: bid?.technique, hands: bid?.hands,
      ...gripGap(end, id), inWindow: first <= end.t && end.t <= last,
      blocked: run.shift?.kind, warning: !!run.touch, intersection: trial.intersect, distance: trial.distance, parts: trial.joint,
    };
    rows.push(row);
    console.log(clip, pass, hz, rows.length, kind, row.gap, row.normalAngle, row.parts);
  }
  return rows;
}

if (import.meta.main) {
  const solo = process.argv[2] === "--solo";
  const rows = [], more = [];
  for (const p of registered) {
    if (solo && !p.reception) continue;
    for (const hz of [120, 240]) rows.push(...await (solo ? alternatives : grips)(p, hz));
    if (solo && !viableOrders(p, rows).length)
      for (const hz of [120, 240]) more.push(...await alternatives(p, hz, true));
  }
  if (solo)
    writeFileSync("reports/registered-reach-steps.csv", csvFormat(more, Object.keys(rows[0])) + "\n");
  const name = solo ? "grip-options" : "grips";
  writeFileSync("reports/registered-" + name + ".csv", csvFormat(rows) + "\n");
}
