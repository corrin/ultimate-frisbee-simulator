import { csvFormat, greatest, range, rollup } from "d3";
import { writeFileSync } from "node:fs";
import plans from "../examples/whole-play.json" with { type: "json" };
import { cutRoom } from "./cut-room.js";

const times = range(180, 301, 6);
const checks = [
  [5, 4, 11, 12],
  [5, 1, 8, 14],
  [2, 4, 7, 11],
  [2, 4, 3, 5],
];
const rows = [];
for (const [clip, number, a, b] of checks) {
  const { orders } = plans.find((p) => p.clip === clip && p.number === number);
  const pair = [a, b].map((id) => orders.find((p) => p.id === id));
  const trials = cutRoom(pair, [times, times]);
  if (trials.length !== times.length ** 2) throw Error("Missing run-up trial");
  const totals = rollup(trials, (t) => t.length, (r) => r.status);
  const best = greatest(trials, (r) => r.through);
  console.log(clip, number, a, b, Object.fromEntries(totals), best);
  for (const { approach, status, through } of trials)
    rows.push({
      clip, pass: number, a, b, hz: 120, approachA: approach[0], approachB: approach[1],
      status, through,
    });
}
writeFileSync("reports/whole-room.csv", csvFormat(rows) + "\n");
