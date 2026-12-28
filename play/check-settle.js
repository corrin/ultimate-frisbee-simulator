import { csvFormat, range, mean } from "d3";
import { writeFileSync } from "node:fs";
import { standing, settled } from "./disc.js";
import { cover, run } from "./run.js";
import { score } from "./score.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };
const ref = passage(play);
const rows = [];
for (const [name, engine] of Object.entries({ standing, settled })) {
  for (const i of range(-1, 18)) {
    const scenario = i < 0 ? play : cover(play, i / 10);
    const r = run(ref[0], scenario, engine);
    const g = score(ref, r);
    const reach = r.diagnosticReach ?? r.event;
    rows.push({
      name,
      key: i < 0 ? "base" : i / 10,
      shifts: g.shiftedPlants.length,
      receiverShifts: g.shiftedPlants.filter((p) => p.id === 2).length,
      receiverHardPlants: r.plants.filter((p) => p.id === 2).length,
      review: !!r.review,
      reach: reach.kind,
      t: reach.t,
      consistent: g.consistent,
      gapError: Math.abs(g.predicted - g.observed),
      O2: g.rows.find((p) => p.id === 2).p95,
      D1: g.rows.find((p) => p.id === 1).p95,
      meanP95: mean(g.rows, (p) => p.p95),
    });
  }
}
writeFileSync("reports/settle.csv", csvFormat(rows) + "\n");
