import { writeFileSync } from "node:fs";
import { cross, csvFormat, groups, min, descending } from "d3";
import fits from "../reports/pivot-pair.json" with { type: "json" };
import { cutRoom } from "./cut-room.js";
import { faceOrders, markingOrders, pivotDuel } from "./pivot-duel.js";
import { surfaceReview } from "./check-airborne-contact.js";

// The first stride sweep puts D8 and O14 at opposite ends of the
// available run-up window. Check neighbouring starts at a camera cadence.
function shortlist() {
  const d = cross([360, 356, 352, 348], [-7.5, 0, 7.5]);
  const o = cross([180, 184, 188, 192], [15, 22.5, 30, 37.5, 45, 52.5]);
  const pair = fits.map(({ order: p, lead }) => ({ ...p, cuts: p.cuts.slice(0, lead) }));
  const rows = [];
  for (const hz of [120, 240]) {
    for (const { approach: [[a, d8], [b, o14]], through, status } of
      cutRoom(pair, [d, o], hz, faceOrders))
      rows.push({ hz, a, d8, b, o14, through, status });
  }
  writeFileSync("reports/marking-steps.csv", csvFormat(rows) + "\n");
  return groups(rows, (r) => [r.a, r.d8, r.b, r.o14].join("/"))
    .map(([, group]) => group)
    .filter((v) => v.length === 2 && v.every((r) => r.status === "clear"));
}

if (import.meta.main) {
  const trials = shortlist();
  console.log("Common approaches", trials.length);
  const rows = [];
  for (const [{ a, d8, b, o14 }] of trials) {
    const entry = { a, d8, b, o14 };
    const plan = markingOrders(entry);
    const ids = [8, 14];
    const runs = await pivotDuel(plan, { inspectSurfaces: ids });
    const distances = runs.map(({ run, row }) => {
      if (row.stopped) return 0;
      return min(surfaceReview(run, plan, ids, "pivot", row.hz, "step").clock, (s) => s.distance);
    });
    rows.push({ ...entry, coarse: distances[0], fine: distances[1], room: min(distances) });
    console.log(rows.length, rows.at(-1));
  }
  rows.sort((a, b) => descending(a.room, b.room));
  if (!rows.length || !rows[0].room) throw Error("No clear marking trial");
  writeFileSync("reports/marking-distance.csv", csvFormat(rows) + "\n");
  writeFileSync("examples/pivot-step.json", JSON.stringify(markingOrders(rows[0]), null, 2) + "\n");
}
