import { readFileSync, writeFileSync } from "node:fs";
import { csvFormat, groups, min, sort } from "d3";
import { closestApproach } from "./cut-room.js";
import opening from "../examples/opening.json" with { type: "json" };

// These run-ins come from a screen of incoming strides on this recording.
// Check the same foot phases and both force directions on both clocks.
const matchups = [
  [3, 5, [[264, 240], [264, 252], [276, 264]]],
  [7, 11, [[204, 198], [204, 196], [204, 194], [202, 192], [202, 186]]],
];

export function coverageTrial(cuts) {
  const plan = structuredClone(opening[0]);
  const checks = [];
  for (const [a, b, entries] of matchups) {
    const pair = [a, b].map((id) => {
      const fit = cuts.find((p) => p.id === id);
      if (fit?.order?.id !== id || fit.scores.length !== 2 ||
          fit.scores.some((p, i) => p.hz !== 120 * (i + 1) || p.interrupted || !(p.peak <= 0.10)))
        throw Error("No close approach for player " + id);
      return fit.order;
    });
    const cases = [];
    for (const force of [0, -1, 1]) for (const hz of [120, 240]) {
      const rivals = [{ ...pair[0], force }, pair[1]];
      const results = closestApproach(rivals, entries, hz);
      for (const { approach: [first, second], ...row } of results) {
        const attempt = { a, b, first, second, force, hz, ...row };
        cases.push(attempt);
        console.log(a, b, first, second, force, hz, row.status, row.gap ?? row.through);
      }
    }
    const candidates = groups(cases, (r) => [r.first, r.second, r.force].join("/"))
      .filter(([, attempts]) => attempts.length === 2 &&
        attempts.every((r) => r.status === "clear" && r.gap > 0));
    const [choice] = sort(candidates, ([, rows]) => -min(rows, (r) => r.gap));
    if (!choice) throw Error("Pair needs contact review at one or both physics rates");
    const [, selected] = choice;
    for (const row of cases) checks.push({ ...row, chosen: selected.includes(row) });
    const [{ first, second, force }] = selected;
    for (const [i, p] of pair.entries()) {
      const index = plan.orders.findIndex((order) => order.id === p.id);
      if (index < 0) throw Error("Runner not in the O12 replay");
      plan.orders[index] = { ...p, runInTicks: i ? second : first, ...(!i && force && { force }) };
    }
  }
  return { plan, checks };
}

if (import.meta.main) {
  const cuts = JSON.parse(readFileSync("reports/coverage-cuts.json", "utf8"));
  const { plan, checks } = coverageTrial(cuts);
  writeFileSync("reports/coverage-approaches.csv", csvFormat(checks) + "\n");
  writeFileSync("examples/coverage.json", JSON.stringify([plan], null, 2) + "\n");
}
