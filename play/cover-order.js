import { orderCheck, reversedRun } from "./order-check.js";
import { lineup, settled } from "./disc.js";
import { labDefense, labHeading } from "./lab-contest.js";
import { run, cover } from "./run.js";
import { score } from "./score.js";
import { max, mean, range } from "d3";
import play from "../examples/lane.json" with { type: "json" };

export const defenses = {
  champion: settled,
  speed: {
    ...settled,
    lineup: (start, present) => lineup(start, labDefense, present, 2),
  },
  heading: {
    ...settled,
    lineup: (start, present) =>
      lineup(start, { heading: labHeading, defenseOnly: true }, present, 2),
  },
};
export function compareCover(ref) {
  const rows = [];
  for (const i of range(-1, 18)) {
    const scenario = i < 0 ? play : cover(play, i / 10);
    for (const [name, engine] of Object.entries(defenses)) {
      const start = ref[0];
      const runs = [
        run(start, scenario, engine),
        reversedRun(start, scenario, engine),
      ];
      const check = orderCheck(...runs);
      const grades = runs.map((r) => score(ref, r));
      const shifts = max(grades, (g) => g.shiftedPlants.length);
      const cutImpulses = max(grades, (g) => g.cutExits.length);
      const contact = runs.some((r) => r.review);
      const first = runs[0].review && runs[0].event;
      rows.push({
        key: i < 0 ? "base" : i / 10,
        name,
        ...check,
        contact,
        pair: first ? first.ids.join(" ") : null,
        firstContact: first ? first.t : null,
        shifts,
        cutImpulses,
        review: check.unstable || contact || shifts > 0 || cutImpulses > 0,
        meanP95: max(grades, (g) => mean(g.rows, (r) => r.p95)),
        gapError: max(grades, (g) => Math.abs(g.predicted - g.observed)),
        D1: max(grades, (g) => g.rows.find((r) => r.id === 1).p95),
        O2: max(grades, (g) => g.rows.find((r) => r.id === 2).p95),
      });
    }
  }
  return rows;
}
