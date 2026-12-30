import { writeFileSync } from "node:fs";
import { csvFormat, cross, mean } from "d3";
import plans from "../examples/whole-play.json" with { type: "json" };
import { arrivalBracket, receiveOrder } from "./receive-orders.js";
import { receiverOnly } from "./rehearse.js";
import { surfaceReview } from "./check-airborne-contact.js";
import { comparison } from "./check-whole.js";

const rows = [];
for (const plan of plans.filter((p) => p.clip === 5 && [2, 4].includes(p.number))) {
  const { clip, number, frame } = plan;
  const { check: { receiver } } = comparison(plan);
  const [first, last] = arrivalBracket(plan);
  for (const [aim, lead, turn] of cross([first, mean([first, last]), last], [0.05, 0.15, 0.25], [false, true])) {
    const reception = receiveOrder(plan, receiver, aim, lead, turn);
    for (const hz of [120, 240]) {
      const run = await receiverOnly({ ...plan, reception }, {
        hz, inspectSurfaces: [receiver], finalSurfaceOnly: true,
      });
      const t = run.history.at(-1).t;
      const trial = surfaceReview(
        { ...run, history: run.history.slice(-1), surfaces: run.surfaces.slice(-1) },
        { clip, pass: number, frame }, [receiver], "single launch", hz, "reach",
      ).clock[0];
      const row = {
        clip, pass: number, receiver, hz, aim, lead, turn, t,
        inWindow: first <= t && t <= last,
        warning: !!run.touch, intersection: trial.intersect,
        distance: trial.distance, parts: trial.joint,
      };
      rows.push(row);
      console.log(number, hz, aim, lead, turn, t, row.distance, row.parts);
    }
  }
}
writeFileSync("reports/whole-reach.csv", csvFormat(rows) + "\n");
