import { mean, range } from "d3";
import prefix from "../examples/lead-in.json" with { type: "json" };
import { withLeadIn } from "./run.js";
import { arrival, components, standing } from "./disc.js";
import { run, cover } from "./run.js";
import { score } from "./score.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };

const ref = passage(play);
const early = {
  ...passage({ ...play, start: prefix.start, end: prefix.start })[0],
  t: (prefix.start - play.start) / 10,
};
function judge(engine, scenario, initial = ref[0]) {
  const result = run(initial, scenario, engine);
  const grade = score(ref, result);
  const paths = grade.rows.map((r) => r.p95);
  const gapError = Math.abs(grade.predicted - grade.observed);
  const sweep = range(18)
    .map((i) => run(initial, cover(scenario, i / 10), engine).event.kind[0])
    .join("");
  const focus = grade.rows.filter((p) => p.id === 1 || p.id === 2);
  return {
    startError: mean(initial.players, (p) => {
      const q = ref[0].players.find((q) => q.id === p.id);
      const actual = result.frames[0].players.find((q) => q.id === p.id);
      return Math.hypot(actual.x - q.x, actual.y - q.y);
    }),
    meanP95: mean(paths),
    worstP95: Math.max(...paths),
    gapError,
    consistent: grade.consistent,
    flagged: grade.flagged,
    event: result.event.kind,
    sweep,
    D1: focus[0].p95,
    O2: focus[1].p95,
    first: Math.min(...focus.map((r) => r.first ?? Infinity)),
  };
}

for (const mode of ["run", "jog", "sprint"]) {
  const scenario = structuredClone(play);
  scenario.moves.find((m) => m[1] === 2)[4] = mode;
  console.log(mode);
  console.table(
    Object.fromEntries(
      Object.entries({
        original: components,
        arrival,
        early: arrival,
        standing,
      }).map(([name, engine]) => {
        const result =
          name === "early"
            ? judge(engine, withLeadIn(scenario, prefix), early)
            : judge(engine, scenario);
        return [
          name,
          Object.fromEntries(
            Object.entries(result).map(([k, v]) => [
              k,
              typeof v === "number" ? +v.toFixed(3) : v,
            ]),
          ),
        ];
      }),
    ),
  );
}
