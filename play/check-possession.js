import { gripRelease, withGrip } from "./hands.js";
import { pacedLane } from "./pace-orders.js";
import {
  possessionReview,
  retrySensitive,
  capturePass,
  catchSeeds,
  contest,
} from "./contest.js";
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
const mode = process.argv[2] ?? "lane";
const comparisons = new Map([
  [
    "lane",
    {
      file: "lane-possession",
      engines: {
        champion: gripRelease,
        heading: withGrip(defenses.heading),
        pace: gripRelease,
      },
    },
  ],
  [
    "grip",
    {
      file: "grip-possession",
      engines: { champion: defenses.champion, grip: gripRelease },
    },
  ],
  [
    "pace",
    {
      file: "pace-possession",
      engines: { champion: defenses.champion, pace: defenses.champion },
    },
  ],
  [
    "legacy",
    {
      file: "possession",
      engines: { champion: defenses.champion, heading: defenses.heading },
    },
  ],
]);
if (!comparisons.has(mode)) throw Error("Unknown lane comparison");
const { file, engines } = comparisons.get(mode);
const paced = engines.pace ? pacedLane(ref, play) : null;
const seeds = catchSeeds(256);
const rows = [];
for (const cue of ["base", ...Array.from({ length: 18 }, (_, i) => i / 10)]) {
  for (const [model, engine] of Object.entries(engines)) {
    const input = model === "pace" ? paced : play;
    const plan = cue === "base" ? input : cover(input, cue);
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
      results[i].some((r) => trace.contact?.t <= (r.t ?? Infinity))
        ? trace.contact.t
        : undefined,
    );
    const attempted = runs[0].attempt ? primary.length : 0;
    const failed = runs[0].attempt?.blocked ? attempted : 0;
    const sensitive =
      mode === "lane"
        ? primary.map(
            (r, i) =>
              retrySensitive(traces[0], r) ||
              retrySensitive(traces[1], reverse[i]),
          )
        : [];
    const pending = (r, i) =>
      sensitive[i] ||
      audit.unstable ||
      changed > 0 ||
      possessionReview(traces[0], r) ||
      possessionReview(traces[1], reverse[i]);
    const matched = (r) => completed(r) && r.t <= end.t;
    const contacted = (r) => traces[0].contact?.t <= (r.t ?? Infinity);
    const completed = (r) =>
      !r.call && r.holder === end.holder && r.outcome === "completion";
    const firstMiss = min(g.rows, (r) => r.first);
    const origin = traces[0].samples[0]?.disc;
    rows.push({
      ...(mode === "grip" || mode === "lane"
        ? { fromX: origin?.x, fromY: origin?.y, height: origin?.height }
        : {}),
      ...(mode === "lane"
        ? {
            retryChanges: sensitive.filter(Boolean).length,
            firstRetrySeed: primary[sensitive.indexOf(true)]?.seed,
          }
        : {}),
      fork:
        cue === "base"
          ? "opening"
          : cue === 0
            ? "tight"
            : [0.5, 0.6, 1.1].includes(cue)
              ? "recovery"
              : "sweep",
      attempted,
      failed,
      completed: primary.filter(completed).length,
      misses: primary.filter(
        (r) =>
          !completed(r) &&
          !r.call &&
          r.outcome !== "unresolved" &&
          r.outcome !== "Failed release",
      ).length,
      contactFlags: primary.filter(contacted).length,
      pendingReview: primary.filter(pending).length,
      undisputedMatches: primary.filter((r, i) => matched(r) && !pending(r, i))
        .length,
      firstPlayers: g.rows
        .filter((r) => r.first != null && r.first === firstMiss)
        .map((r) => (r.team ? "D" : "O") + r.id)
        .join(" "),

      cue,
      model,
      release: runs[0].releaseTime,
      ...audit,
      changed,
      contact,
      shifts: g.shiftedPlants.length,
      meanP95: mean(g.rows, (r) => r.p95),
      firstMiss,
      recordedGap: g.observed,
      gap: g.predicted,
      recordedHolder: end.holder,
      recordedTime: end.t,
      seed: first.seed,
      outcome: first.outcome,
      holder: first.holder,
      resolutionTime: first.t,
      trials: seeds.length,
      matched: primary.filter(matched).length,
      unresolved: primary.filter((r) => r.call || r.outcome === "unresolved")
        .length,
      review: g.flagged || primary.some(pending),
    });
  }
}
writeFileSync("reports/" + file + ".csv", csvFormat(rows) + "\n");
