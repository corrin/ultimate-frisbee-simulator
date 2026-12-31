import { score } from "./score.js";
import { run, cover } from "./run.js";
import { probeGrip } from "./hands.js";
import { reactive } from "./sight.js";
import {
  capturePass,
  contest,
  catchSeeds,
  possessionReview,
  retrySensitive,
} from "./contest.js";
import { settled } from "./disc.js";
import { passage } from "./recording.js";
import { csvFormat } from "d3";
import { writeFileSync } from "node:fs";
import play from "../examples/lane.json" with { type: "json" };
const ref = passage(play);
const start = ref[0];
const rows = [];
for (const cue of ["opening", 0, 0.5, 0.6, 1.1, "turn"]) {
  const plan =
    cue === "opening"
      ? play
      : cue === "turn"
        ? { ...play, moves: [...play.moves, [0.6, 2, 47, 18, "sprint"]] }
        : cover(play, cue);
  for (const model of ["champion", "visual"]) {
    const engine =
      model === "champion"
        ? settled
        : reactive("round", settled.dt, typeof cue === "string");
    for (const reversed of [false, true]) {
      const initial = reversed
        ? { ...start, players: start.players.toReversed() }
        : start;
      const candidate = probeGrip(engine);
      const trace = capturePass(initial, plan, candidate);
      const grade =
        cue === "opening"
          ? score(ref, run(initial, plan, candidate))
          : undefined;
      const outcomes = catchSeeds(256).map((seed) => contest(trace, seed));
      const first = outcomes[0];
      const pending = outcomes.filter(
        (r) => possessionReview(trace, r) || retrySensitive(trace, r),
      ).length;
      const decision = trace.defense?.find(
        (r) => r.order && r.delivered < first.t,
      );
      const live = trace.samples.filter((s) => s.t <= first.t);
      const crossing = live.find((s) => s.disc.x <= 47);
      const defender = (s) => s.bodies.find((p) => p.id === 1).pos;
      rows.push({
        pending,
        gap: grade?.predicted,
        cutterP95: grade?.rows.find((p) => p.id === 2).p95,
        cue,
        model,
        reversed,
        cutter: trace.log?.find((r) => r.order && r.delivered < first.t)
          ?.delivered,
        observed: decision?.captured,
        delivered: decision?.delivered,
        plant: decision?.plant < first.t ? decision.plant : undefined,
        crossing: crossing?.t,
        defenderX: crossing && defender(crossing).x,
        arrival: live.find((s) => defender(s).x >= 47)?.t,
        contact: trace.contact?.t <= first.t ? trace.contact.t : undefined,
        outcome: first.outcome,
        resolution: first.t,
        holder: first.holder,
        matched: outcomes.filter((r) => !r.call && r.holder === 2 && r.t <= 1.8)
          .length,
        unresolved: outcomes.filter((r) => r.call || r.outcome === "unresolved")
          .length,
      });
    }
  }
}
writeFileSync("reports/grip-recovery.csv", csvFormat(rows) + "\n");
