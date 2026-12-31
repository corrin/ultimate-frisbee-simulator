import { readFileSync, writeFileSync } from "node:fs";
import { csvFormat, min } from "d3";
import { closestApproach } from "./cut-room.js";
import { markingStart } from "./marking.js";
import coverage from "../examples/coverage.json" with { type: "json" };

// D7 and O11 close twice on this route. Check each incoming position at
// both rates, with the same requests and the same run-in on every trial.
const entries = [
  [0, 0], [-0.012, -0.006], [-0.014, 0], [-0.012, 0.003],
];

function approach(cuts, dx, dy) {
  const plan = markingStart(coverage[0], 0.01);
  for (const id of [6, 7]) {
    const at = plan.orders.findIndex((p) => p.id === id);
    const row = cuts.find((r) => r.id === id);
    if (at < 0 || row?.order?.id !== id || row.order.team !== plan.orders[at].team ||
        row.scores.length !== 2 || row.scores.some((r, i) => r.hz !== 120 * (i + 1) ||
          r.interrupted || !(r.peak <= 0.10 && r.measured <= 0.5 && r.rolling <= 0.5)))
      throw Error("Missing O6 or D7 rehearsal");
    plan.orders[at] = structuredClone(row.order);
    if (id === 7) {
      plan.orders[at].start[0] += dx;
      plan.orders[at].start[1] += dy;
    }
  }
  return plan;
}

if (import.meta.main) {
  const cuts = JSON.parse(readFileSync("reports/pace-cuts.json", "utf8"));
  const attempts = entries.map(([dx, dy]) => {
    const plan = approach(cuts, dx, dy);
    const pair = [7, 11].map((id) => plan.orders.find((p) => p.id === id));
    const rows = [120, 240].map((hz) => {
      const [{ approach, ...result }] = closestApproach(pair, [pair.map((p) => p.runInTicks)], hz);
      console.log(dx, dy, hz, result.status, result.gap);
      return { startX: dx, startY: dy, hz, ...result };
    });
    return { plan, rows };
  });
  const eligible = attempts.filter((a) => a.rows.every((r) => r.status === "clear" && r.gap > 0));
  const closest = (a) => min(a.rows, (r) => r.gap);
  const [chosen] = eligible.sort((a, b) => closest(b) - closest(a));
  if (!chosen) throw Error("All D7 and O11 approaches have a disputed contact");
  const scores = attempts.flatMap((a) => a.rows.map((r) => ({ ...r, selected: a === chosen })));
  writeFileSync("reports/pace-approaches.csv", csvFormat(scores) + "\n");
  writeFileSync("examples/pace.json", JSON.stringify([chosen.plan], null, 2) + "\n");
}
