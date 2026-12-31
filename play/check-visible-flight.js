import {
  capturePass,
  catchSeeds,
  contest,
  retrySensitive,
  possessionReview,
} from "./contest.js";
import { probeGrip, gripRelease } from "./hands.js";
import { reactive } from "./sight.js";
import { run } from "./run.js";
import { passage } from "./recording.js";
import { score } from "./score.js";
import { csvFormat } from "d3";
import { writeFileSync } from "node:fs";
import play from "../examples/lane.json" with { type: "json" };

const ref = passage(play),
  seeds = catchSeeds(256);
const rows = [];
for (const [name, at, fake, screen] of [
  ["opening", play.pass.at],
  ["delay", 1.6],
  ["hold", Infinity],
  ["fake", Infinity, true],
  ["fakeThrow", 1.6, true],
  ["screen", 1.2, false, [48.23, 23.4]],
  ["lane", 1.2, false, [49.5, 25.25]],
]) {
  const start = structuredClone(ref[0]);
  if (screen)
    Object.assign(
      start.players.find((p) => p.id === 3),
      { x: screen[0], y: screen[1] },
    );
  const plan = {
    ...play,
    pass: { ...play.pass, at },
    moves: screen ? play.moves.filter((m) => m[1] !== 3) : play.moves,
    gestures: fake
      ? [
          [0.4, "windup"],
          [0.7, "fake"],
        ]
      : [],
  };
  for (const cue of ["script", "visible", "gap", "size", "combined"]) {
    for (const shape of cue === "script" ? ["script"] : ["round", "box"]) {
      const engine =
        cue === "script"
          ? gripRelease
          : probeGrip(
              reactive(shape, undefined, false, cue === "visible" ? null : cue),
            );
      for (const reverse of [false, true]) {
        const initial = reverse
          ? { ...start, players: start.players.toReversed() }
          : start;
        const lane = run(initial, plan, engine);
        const decision = lane.log?.find((r) => r.order);
        const opening = name === "opening";
        const grade = opening ? score(ref, lane) : undefined;
        const trace = Number.isFinite(at)
          ? capturePass(initial, plan, engine)
          : null;
        const results = trace
          ? (opening ? seeds : seeds.slice(0, 1)).map((seed) =>
              contest(trace, seed),
            )
          : [];
        const first = results[0];
        rows.push({
          name,
          cue,
          shape,
          reverse,
          release: lane.releaseTime,
          captured: decision?.captured,
          delivered: decision?.delivered,
          early: decision != null && decision.captured < at,
          beforeRuling: decision != null && decision.delivered < first?.t,
          outcome: first?.outcome,
          holder: first?.holder,
          resolution: first?.t,
          trials: results.length,
          matched: opening
            ? results.filter(
                (r) => !r.call && r.holder === 2 && r.t <= ref.at(-1).t,
              ).length
            : undefined,
          pending: results.filter(
            (r) => possessionReview(trace, r) || retrySensitive(trace, r),
          ).length,
          cutterP95: grade?.rows.find((p) => p.id === 2).p95,
          gap: grade?.predicted,
        });
      }
    }
  }
}
writeFileSync("reports/visible-flight.csv", csvFormat(rows) + "\n");
