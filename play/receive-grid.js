import { deepStrictEqual } from "node:assert";
import { cross, group, mean, range } from "d3";
import { arrivalBracket } from "./receive-orders.js";
import { reachedOnBothClocks } from "./catch-observer.js";

// When the opening, middle and closing targets all fail, try the
// 120 Hz physics ticks that fall inside the same camera bracket.
export function crossings(plan, steps) {
  const [first, last] = arrivalBracket(plan);
  return steps
    ? range(Math.ceil(first * 120), Math.floor(last * 120) + 1).map((tick) => tick / 120)
    : [first, mean([first, last]), last];
}

export function viableOrders(plan, rows, steps = false) {
  const trials = rows.filter((r) => r.clip === plan.clip && r.pass === plan.number &&
    (r.kind == null || r.kind === "auto"));
  const pairs = group(trials, (r) => [r.aim, r.lead, r.turn].join("/"));
  const choices = cross(crossings(plan, steps), [0.05, 0.15, 0.25], [false, true]);
  deepStrictEqual([...pairs.keys()], choices.map((q) => q.join("/")), "Incomplete reach options");
  for (const pair of pairs.values())
    deepStrictEqual(pair.map((r) => r.hz), [120, 240], "Incomplete catch clocks");
  return [...pairs.values()].filter(reachedOnBothClocks);
}
