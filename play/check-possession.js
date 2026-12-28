import { capturePass, catchSeeds, contest } from "./contest.js";
import { run, cover } from "./run.js";
import { score } from "./score.js";
import { orderCheck } from "./order-check.js";
import { defenses } from "./cover-order.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };
import { csvFormat, mean, min } from "d3";
import { writeFileSync } from "node:fs";

const ref = passage(play),
  start = ref[0],
  end = ref.at(-1);
const seeds = catchSeeds(256);
const rows = [];
for (const cue of ["base", ...Array.from({ length: 18 }, (_, i) => i / 10)]) {
  const plan = cue === "base" ? play : cover(play, cue);
  for (const model of ["champion", "heading"]) {
    const engine = defenses[model];
    const starts = [start, { ...start, players: start.players.toReversed() }];
    const runs = starts.map((s) => run(s, plan, engine));
    const audit = orderCheck(...runs);
    const traces = starts.map((s) => capturePass(s, plan, engine));
    const g = score(ref, runs[0]);
    const results = traces.map((trace) =>
      seeds.map((seed) => contest(trace, seed)),
    );
    const [primary, reverse] = results;
    const first = primary[0];
    const changed = primary.filter(({ holder, t, outcome, call }, i) => {
      const b = reverse[i];
      return (
        holder !== b.holder ||
        t !== b.t ||
        outcome !== b.outcome ||
        call !== b.call
      );
    }).length;
    const contact = min(traces, (trace, i) =>
      results[i].some((r) => trace.contact?.t <= (r.t ?? end.t))
        ? trace.contact.t
        : undefined,
    );
    rows.push({
      cue,
      model,
      release: runs[0].releaseTime,
      ...audit,
      changed,
      contact,
      shifts: g.shiftedPlants.length,
      meanP95: mean(g.rows, (r) => r.p95),
      firstMiss: min(g.rows, (r) => r.first),
      recordedGap: g.observed,
      gap: g.predicted,
      recordedHolder: end.holder,
      recordedTime: end.t,
      seed: first.seed,
      outcome: first.outcome,
      holder: first.holder,
      resolutionTime: first.t,
      trials: seeds.length,
      matched: primary.filter(
        (r) => r.t <= end.t && r.holder === end.holder && !r.call,
      ).length,
      unresolved: primary.filter((r) => r.call || r.outcome === "unresolved")
        .length,
      review: g.flagged || audit.unstable || changed > 0 || contact != null,
    });
  }
}
writeFileSync("reports/possession.csv", csvFormat(rows) + "\n");
