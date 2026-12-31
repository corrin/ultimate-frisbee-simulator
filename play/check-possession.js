import { gripRelease, gripStops, heldPlane, probeGrip } from "./hands.js";
import { releaseReview } from "./handoff.js";
import { defensiveLead, pacedLane } from "./pace-orders.js";
import {
  possessionReview,
  retrySensitive,
  capturePass,
  catchSeeds,
  contest,
} from "./contest.js";
import prefix from "../examples/lead-in.json" with { type: "json" };
import { run, cover, withLeadIn } from "./run.js";
import { score } from "./score.js";
import { orderCheck } from "./order-check.js";
import { defenses } from "./cover-order.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };
import { laneTurns } from "./lane-turns.js";
import { csvFormat, mean, min } from "d3";
import { writeFileSync } from "node:fs";

const ref = passage(play),
  start = ref[0],
  end = ref.at(-1);
const mode = process.argv[2] ?? "lane";
const approach = ["approach", "lead", "cutter"].includes(mode);
const checkRetries = mode === "lane" || mode === "handoff" || approach;
const comparisons = new Map([
  [
    "handoff",
    {
      file: "handoff",
      engines: { command: gripRelease, heldPlane },
    },
  ],
  [
    "cutter",
    {
      file: "cutter-possession",
      engines: {
        champion: gripRelease,
        cutterTurn: gripRelease,
        pairTurn: gripRelease,
        defensiveStops: gripStops,
        movingTurn: gripStops,
        movingPair: gripStops,
      },
    },
  ],
  [
    "lead",
    {
      file: "lead-possession",
      engines: {
        approach: gripRelease,
        defensiveLead: gripRelease,
        movingStops: gripStops,
        defensiveStops: gripStops,
      },
    },
  ],
  [
    "approach",
    {
      file: "approach-possession",
      engines: {
        champion: gripRelease,
        approach: gripRelease,
        stops: gripStops,
        movingStops: gripStops,
      },
    },
  ],
  [
    "lane",
    {
      file: "lane-possession",
      engines: {
        champion: gripRelease,
        heading: probeGrip(defenses.heading),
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
const earlier = approach
  ? passage({ ...play, start: prefix.start, end: play.start })
  : null;
if (earlier) {
  if (earlier.some((f) => f.holder !== play.pass.id))
    throw Error("Unstable pivot in lead-in");
  earlier[0].t = (prefix.start - play.start) / 10;
}
const seeds = catchSeeds(256);
const moving = approach ? withLeadIn(play, prefix) : null;
const inferred =
  mode === "lead" || mode === "cutter"
    ? withLeadIn(play, defensiveLead(earlier, prefix))
    : null;
const rows = [];
for (const cue of ["base", ...Array.from({ length: 18 }, (_, i) => i / 10)]) {
  for (const [model, engine] of Object.entries(engines)) {
    const lead = [
      "defensiveLead",
      "defensiveStops",
      "movingTurn",
      "movingPair",
    ].includes(model)
      ? inferred
      : model === "approach" || model === "movingStops"
        ? moving
        : null;
    const base = lead ?? (model === "pace" ? paced : play);
    const input = ["pairTurn", "movingPair"].includes(model)
      ? laneTurns(base, true)
      : ["cutterTurn", "movingTurn"].includes(model)
        ? laneTurns(base, false)
        : base;
    const initial = lead ? earlier[0] : start;
    const plan = cue === "base" ? input : cover(input, cue);
    const starts = [
      initial,
      { ...initial, players: initial.players.toReversed() },
    ];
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
    const sensitive = checkRetries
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
      releaseReview: releaseReview(runs[0].attempt),
      ...(mode === "handoff" ? runs[0].attempt.handoff : {}),
      ...(mode === "grip" || checkRetries
        ? { fromX: origin?.x, fromY: origin?.y, height: origin?.height }
        : {}),
      ...(checkRetries
        ? {
            retryChanges: sensitive.filter(Boolean).length,
            firstRetrySeed: primary[sensitive.indexOf(true)]?.seed,
          }
        : {}),
      ...(approach
        ? {
            cutterP95: g.rows.find((p) => p.id === 2).p95,
            defenderP95: g.rows.find((p) => p.id === 1).p95,
            initialSpeed: mean(runs[0].frames[0].players, (p) => p.speed),
            startTime: initial.t,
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
      cutImpulses: g.cutExits.length,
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
