import { gripRelease } from "./hands.js";
import { csvFormat, rollup, range, max } from "d3";
import { writeFileSync } from "node:fs";
import {
  capturePass,
  contest,
  catchSeeds,
  differentRuling,
} from "./contest.js";
import { standing, settled } from "./disc.js";
import { run, cover } from "./run.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };

const start = passage(play)[0];
const seeds = catchSeeds(256);
for (const [prefix, engine] of [
  ["grip-", gripRelease],
  ["", standing],
  ["settled-", settled],
]) {
  const rows = [],
    details = [];
  for (const i of range(-1, 18)) {
    const scenario = i < 0 ? play : cover(play, i / 10);
    const lane = run(start, scenario, engine);
    const trace = capturePass(start, scenario, engine);
    const reach = lane.diagnosticReach ?? lane.event;
    const key = i < 0 ? "base" : String(i / 10);
    let native;
    for (const stride of engine === gripRelease || i < 0 || (i >= 7 && i <= 10)
      ? [1, 2, 4]
      : [1]) {
      const trials = seeds.map((seed) => contest(trace, seed, { stride }));
      native ??= trials;
      const kind = (r) => r.call ?? r.outcome;
      const counts = rollup(trials, (group) => group.length, kind);
      const changed = trials.filter((r, j) =>
        differentRuling(r, native[j]),
      ).length;
      const count = (k) => counts.get(k) ?? 0;
      const row = {
        key,
        hz: 120 / stride,
        review: !!lane.review,
        reach: reach.kind,
        reachTime: reach.t,
        n: trials.length,
        completions: count("completion"),
        interceptions: count("interception"),
        blocks: count("block"),
        drops: count("drop"),
        fouls: count("foul"),
        strips: count("strip"),
        retries: trials.filter((r) => r.rolls.length > 1).length,
        maxRolls: max(trials, (r) => r.rolls.length),
        changed,
      };
      if (
        row.completions +
          row.interceptions +
          row.blocks +
          row.drops +
          row.fouls +
          row.strips !==
        row.n
      )
        throw Error("Unclassified result " + JSON.stringify([...counts]));
      rows.push(row);
      if (engine !== gripRelease && (i < 0 || (i >= 7 && i <= 10))) {
        for (const r of trials)
          details.push({
            key,
            hz: row.hz,
            seed: r.seed,
            first: r.rolls[0]?.t,
            attempts: r.rolls.length,
            t: r.t,
            outcome: r.outcome,
            player: r.player,
            call: r.call,
            remedy: r.remedy,
            phase: r.phase,
            holder: r.holder,
          });
      }
    }
  }
  writeFileSync("reports/" + prefix + "contest.csv", csvFormat(rows) + "\n");
  if (details.length)
    writeFileSync(
      "reports/" + prefix + "contest-trials.csv",
      csvFormat(details) + "\n",
    );
}
