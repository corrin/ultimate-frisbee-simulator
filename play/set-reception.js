import { readFileSync, writeFileSync } from "node:fs";
import { autoType, csvParse, group, mean, sort } from "d3";
import plans from "../examples/whole-play.json" with { type: "json" };
import { arrivalBracket, receiveOrder } from "./receive-orders.js";
import { comparison } from "./check-whole.js";

const entries = csvParse(readFileSync("reports/whole-run-ins.csv", "utf8"), autoType)
  .filter((r) => r.chosen);
const timed = process.argv.includes("--registered");
const source = timed ? "registered-grip-options" : "whole-reach";
const candidates = csvParse(readFileSync("reports/" + source + ".csv", "utf8"), autoType)
  .filter((r) => !timed || r.kind === "auto");
if (entries.length !== 5 || candidates.length !== 72) throw Error("Incomplete pair or reach trials");
const trials = timed ? JSON.parse(readFileSync("examples/registered.json", "utf8")) : structuredClone(plans);
for (const p of trials) {
  const match = (r) => r.clip === p.clip && r.pass === p.number;
  for (const { a, b, approachA, approachB } of entries.filter(match)) {
    p.orders.find((r) => r.id === a).runInTicks = approachA;
    p.orders.find((r) => r.id === b).runInTicks = approachB;
  }
  if (candidates.some(match)) {
    const { receiver } = comparison(p).check;
    const pairs = group(candidates.filter(match), (r) => [r.aim, r.lead, r.turn].join("/"));
    const valid = [...pairs.values()].filter(([a, b, ...others]) =>
      b && !others.length && a.hz === 120 && b.hz === 240 &&
      [a, b].every((row) => row.warning && row.inWindow && row.intersection &&
        /thumb|index|middle|ring|pinky|hand/i.test(row.parts)));
    // Prefer agreement on first contact, then a reach without a whole-body
    // turn. Break ties at the middle of the bracket and tested reach times.
    const centre = mean(arrivalBracket(p));
    const choice = sort(valid, ([a, b]) => Math.abs(a.t - b.t), ([a]) => Number(a.turn),
      ([a]) => Math.abs(a.aim - centre), ([a]) => Math.abs(a.lead - 0.15))[0];
    if (!choice) throw Error("No shared finger or hand contact");
    const [{ aim, lead, turn }] = choice;
    p.reception = receiveOrder(p, receiver, aim, lead, turn);
  }
}
writeFileSync(timed ? "examples/registered.json" : "examples/cued.json", JSON.stringify(trials, null, 2) + "\n");
