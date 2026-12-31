import { writeFileSync } from "node:fs";
import { csvFormat, cross } from "d3";
import plans from "../examples/whole-play.json" with { type: "json" };
import { arrivalBracket, receiveOrder } from "./receive-orders.js";
import { crossings, viableOrders } from "./receive-grid.js";
import { referenceReceiver } from "./rehearse.js";
import { surfaceReview } from "./check-airborne-contact.js";
import { comparison } from "./check-whole.js";

async function examine(plan, rows, steps = false) {
  const { clip, number, frame } = plan;
  const { check: { receiver } } = comparison(plan);
  const [first, last] = arrivalBracket(plan);
  for (const [aim, lead, turn] of cross(crossings(plan, steps), [0.05, 0.15, 0.25], [false, true])) {
    const reception = receiveOrder(plan, receiver, aim, lead, turn);
    for (const hz of [120, 240]) {
      const run = await referenceReceiver({ ...plan, reception }, {
        hz, inspectJump: true, inspectSurfaces: [receiver], finalSurfaceOnly: true,
      });
      const t = run.history.at(-1).t;
      const trial = surfaceReview(
        { ...run, history: run.history.slice(-1), surfaces: run.surfaces.slice(-1) },
        { clip, pass: number, frame }, [receiver], "single launch", hz, "reach",
      ).clock[0];
      const bid = run.jumps.flat().find((p) => p.technique);
      const row = {
        clip, pass: number, receiver, hz, aim, lead, turn, t, technique: bid?.technique, hands: bid?.hands,
        inWindow: first <= t && t <= last,
        blocked: run.shift?.kind, warning: !!run.touch, intersection: trial.intersect,
        distance: trial.distance, parts: trial.joint,
      };
      rows.push(row);
      console.log(number, hz, aim, lead, turn, t, row.distance, row.parts);
    }
  }
}

const rows = [], more = [];
for (const plan of plans.filter((p) => p.clip === 5 && [2, 4].includes(p.number))) {
  await examine(plan, rows);
  if (!viableOrders(plan, rows).length) await examine(plan, more, true);
}
writeFileSync("reports/whole-reach-steps.csv", csvFormat(more, Object.keys(rows[0])) + "\n");
writeFileSync("reports/whole-reach.csv", csvFormat(rows) + "\n");
