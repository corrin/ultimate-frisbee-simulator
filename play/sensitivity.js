import { csvParse, autoType, csvFormat, mean, groups } from "d3";
import { readFileSync, writeFileSync } from "node:fs";
import { Vector2 } from "three";
import { passage } from "./recording.js";
import { run } from "./run.js";
import { lineup, standing } from "./disc.js";
import play from "../examples/lane.json" with { type: "json" };

const read = (name) =>
  csvParse(readFileSync("reports/" + name + ".csv", "utf8"), autoType);
const cuts = read("ufa-cuts").map((r) => ({
  ...r,
  flag: r.fast === "True" || r.edge === "True",
}));
const baseline = read("matched").filter((r) => r.sport === "Ultimate");
const lab = read("lab-routes");
if (cuts.length !== 27 || cuts.filter((r) => !r.flag).length !== 25)
  throw Error("Unexpected development set");
const rows = [];
for (const c of cuts) {
  const belongs = (r) => r.match === "Q2-" + c.clip && r.player === c.player;
  const runs = baseline.filter(belongs),
    alternatives = lab.filter(belongs);
  if (
    runs.length !== 3 ||
    alternatives.length !== 4 ||
    alternatives.some(
      (r) =>
        r.entry !== runs[0].entry ||
        r.degrees !== runs[0].degrees ||
        r.exit !== runs[0].exit,
    )
  )
    throw Error("Ambiguous cut");
  for (const variant of ["run", "maintain", "early"]) {
    const base = runs.find((r) => r.variant === variant);
    const subset = alternatives.filter(
      (r) => r.hold === (variant === "maintain"),
    );
    const pair = variant === "early" ? [base] : [base, ...subset];
    const common = pair.every((r) => r.matched);
    for (const r of pair) {
      rows.push({
        ...r,
        flag: c.flag,
        variant,
        model: r === base ? "baseline" : r.planned ? "planned" : "reactive",
        common,
        gap:
          variant === "early"
            ? null
            : r === base
              ? subset[0].baselineGap
              : r.meanGap,
      });
    }
  }
}
const summary = [];
for (const [variant, model, set] of groups(
  rows,
  (r) => r.variant,
  (r) => r.model,
).flatMap(([v, ms]) => ms.map(([m, s]) => [v, m, s]))) {
  for (const group of ["all", "unflagged"]) {
    const cases = set.filter((r) => group === "all" || !r.flag);
    const hits = cases.filter((r) => r.matched),
      paired = cases.filter((r) => r.common);
    const timed = hits.filter((r) => r.seconds != null && r.simSeconds != null);
    summary.push({
      variant,
      model,
      group,
      n: cases.length,
      matched: hits.length,
      exitMAE: mean(hits, (r) => Math.abs(r.error)),
      exitBias: mean(hits, (r) => r.error),
      unresolved: hits.length - timed.length,
      inside: timed.filter(
        (r) =>
          Math.abs(r.error) <= 0.5 &&
          Math.abs(r.seconds - r.simSeconds) <= 0.100001,
      ).length,
      common: variant === "early" ? null : paired.length,
      commonExitMAE:
        variant === "early" ? null : mean(paired, (r) => Math.abs(r.error)),
      pathGap: mean(cases, (r) => r.gap),
    });
  }
}
writeFileSync("reports/ufa-sensitivity.csv", csvFormat(summary) + "\n");

// The same fixed command line is the reference for tracked positions and motor plants.
const ref = passage(play);
const lateral = [];
const steps = [];
for (const [at, id, x, y, mode] of play.moves) {
  if (
    at !== 0 ||
    mode !== "sprint" ||
    play.moves.filter((m) => m[1] === id).length !== 1
  )
    continue;
  const actor = (f) => f.players.find((p) => p.id === id);
  const start = actor(ref[0]);
  const origin = new Vector2(start.x, start.y);
  const heading = new Vector2(x, y).sub(origin).normalize();
  const offset = (x, y) => heading.cross(new Vector2(x, y).sub(origin));
  const plants = [];
  let last = -Infinity;
  const result = run(ref[0], play, {
    ...standing,
    lineup: (s) =>
      lineup(s, true, (t, players) => {
        const p = players.find((p) => p.id === id);
        if (p.foot.t > last && p.foot.t > 0 && t <= ref.at(-1).t) {
          plants.push({
            t,
            foot: p.foot.planted,
            side: offset(p.foot.pos.x, p.foot.pos.z),
            root: offset(p.pos.x, p.pos.z),
          });
          last = p.foot.t;
        }
      }),
  });
  for (const [i, frame] of ref.entries()) {
    const r = actor(frame),
      s = actor(result.frames[i]);
    lateral.push({
      id,
      t: frame.t,
      track: offset(r.x, r.y),
      motor: offset(s.x, s.y),
    });
  }
  steps.push(...plants.map((p) => ({ id, ...p })));
}
writeFileSync("reports/lane-plants.csv", csvFormat(steps) + "\n");
writeFileSync("reports/lane-lateral.csv", csvFormat(lateral) + "\n");
