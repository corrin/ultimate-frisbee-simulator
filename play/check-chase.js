import { writeFileSync } from "node:fs";
import { csvFormat } from "d3";
import turns from "../examples/facing.json" with { type: "json" };
import starts from "../examples/registered.json" with { type: "json" };
import midfield from "../examples/midfield.json" with { type: "json" };
import opening from "../examples/opening.json" with { type: "json" };
import chase from "../examples/chase.json" with { type: "json" };
import { referencePass } from "./rehearse.js";
import { photographs, compareTurns } from "./check-facing.js";
import { photographed, views } from "./check-whole-poses.js";
import { comparison, surfaceLimit } from "./check-whole.js";
import { wholeScore } from "./whole-score.js";

const game = (plays) => plays.find((p) => p.clip === 2 && p.number === 4);
const earlier = process.argv[2] === "--opening";
const test = earlier ? "opening" : "chase";
const challengers = earlier ? [[test, opening]] : [["facing", turns], [test, chase]];
const shirts = photographs();
const shots = views(["pursuit", "pursuit-check", "check"]);
if (earlier) for (const [video] of midfield.heads) for (const id of midfield.players)
  shots.push({ name: "midfield", clip: midfield.clip, video, id });
const angles = [], poses = [], intervals = [];
for (const hz of [120, 240]) {
  const scored = {};
  for (const [name, plans] of [["registered", starts], ...challengers]) {
    const plan = game(plans);
    const run = await referencePass(plan, { hz, inspectBody: true });
    const { track, check } = comparison(plan, name);
    const warning = surfaceLimit(plan, run, hz, name);
    const score = wholeScore(plan, check, track, run, hz, warning);
    scored[name] = run.history.slice(0, score.ticks.length);
    if (name === "registered") continue;
    poses.push(...photographed(plan, name, hz, run, shots, warning));
    const { track: other } = comparison(plan, name === test ? "facing" : "chase");
    const alternate = wholeScore(plan, check, other, run, hz, warning);
    for (const [i, row] of score.lineups.entries()) {
      for (const p of row.errors) {
        const against = alternate.lineups[i].errors.find((q) => p.id === q.id);
        intervals.push({
          hz, name, id: p.id, t: row.t,
          published: (name === test ? against : p).miss,
          estimate: (name === test ? p : against).miss,
        });
      }
    }
    console.log(name, hz, score.ticks.length, score.summary.stop, score.summary.ids);
  }
  angles.push(...compareTurns(game(earlier ? opening : chase), hz, shirts, scored.registered, scored[test]));
}
for (const [tag, rows] of Object.entries({ angles, poses, intervals }))
  writeFileSync("reports/" + test + "-" + tag + ".csv", csvFormat(rows) + "\n");
