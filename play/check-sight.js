import { probeGrip } from "./hands.js";
import { reactive } from "./sight.js";
import {
  capturePass,
  contest,
  catchSeeds,
  possessionReview,
  retrySensitive,
} from "./contest.js";
import { passage } from "./recording.js";
import { settled } from "./disc.js";
import play from "../examples/lane.json" with { type: "json" };
import { csvFormat } from "d3";
import { writeFileSync } from "node:fs";
const start = passage(play)[0];
const rows = [];
for (const screen of ["opening", "lane", "midpoint"]) {
  const initial = structuredClone(start);
  if (screen !== "opening")
    Object.assign(
      initial.players.find((p) => p.id === 3),
      screen === "lane" ? { x: 49.5, y: 25.25 } : { x: 48.23, y: 23.4 },
    );
  const plan =
    screen !== "opening"
      ? { ...play, moves: play.moves.filter((m) => m[1] !== 3) }
      : play;
  for (const shape of ["script", "round", "box"]) {
    for (const dt of [settled.dt, settled.dt / 2]) {
      const engine =
        shape === "script" ? { ...settled, dt } : reactive(shape, dt);
      const trace = capturePass(initial, plan, probeGrip(engine));
      const reaction = trace.log?.find((r) => r.order);
      const results = catchSeeds(256).map((seed) => contest(trace, seed));
      const first = results[0];
      const pending = results.filter(
        (r) => possessionReview(trace, r) || retrySensitive(trace, r),
      ).length;
      rows.push({
        pending,
        screen,
        shape,
        dt,
        jerseyAt13: trace.log?.find((r) => r.captured === 1.3)?.visual.jersey,
        visible: reaction?.captured,
        response:
          reaction?.delivered < first.t ? reaction.delivered : undefined,
        responses: results.filter((r) => reaction?.delivered < r.t).length,
        firstOutcome: first.outcome,
        resolution: first.t,
        holder: first.holder,
        matched: results.filter((r) => r.t <= 1.8 && r.holder === 2 && !r.call)
          .length,
        contact: results.filter((r) => trace.contact?.t <= r.t).length,
        unresolved: results.filter(
          (r) => r.call || !r.outcome || r.outcome === "unresolved",
        ).length,
      });
    }
  }
}
writeFileSync("reports/grip-sight.csv", csvFormat(rows) + "\n");
