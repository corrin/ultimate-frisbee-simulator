import { readFileSync, writeFileSync } from "node:fs";
import { csvFormat, csvParse, mean, range } from "d3";
import { passage } from "./recording.js";
import { angleError, turn } from "./turn.js";
import { freshCut } from "./drills.js";

const trials = JSON.parse(
  readFileSync("data/reference/DFL/development.json", "utf8"),
);
const rows = [],
  curves = [];
if (trials.length !== 12) throw Error("Expected twelve development cuts");
if (trials.some((t) => !["J03WMX", "J03WN1"].includes(t.match)))
  throw Error("Reserved match");
const ultimate = csvParse(readFileSync("examples/cut-windows.csv", "utf8"))
  .filter((r) => r.source === "Q2" && r.split === "development")
  .map((r) => {
    const clip = Number(r.match_or_clip);
    if (![1, 2, 3, 4, 5].includes(clip))
      throw Error("Outside Ultimate development split");
    const frames = passage({
      source: "2_" + clip,
      start: +r.start_frame,
      end: +r.end_frame,
    });
    const reference = frames.map((f) => {
      const { x, y } = f.players.find((p) => p.id === +r.player);
      return [x, y];
    });
    return { match: "Q2-" + clip, player: r.player, band: r.band, reference };
  });
if (ultimate.length !== 27) throw Error("Expected 27 Ultimate cuts");
for (const { reference, match, player, band } of [...trials, ...ultimate]) {
  const sport = match.startsWith("Q2-") ? "Ultimate" : "Football";
  const observed = turn(reference);
  const pace = Math.round(observed.entry * 2) / 2;
  const angle = Math.round(observed.angle / 5) * 5;
  for (const [variant, settings] of Object.entries({
    run: {},
    early: { cue: -0.3 },
    maintain: { hold: true },
  })) {
    const sim = turn(freshCut({ pace, angle, ...settings }));
    const matched =
      Math.abs(observed.entry - sim.entry) <= 0.5 &&
      angleError(observed.angle, sim.angle) <= 15;
    const row = {
      sport,
      match,
      player,
      band,
      variant,
      pace,
      angle,
      matched,
      entry: observed.entry,
      simEntry: sim.entry,
      degrees: observed.angle,
      simDegrees: sim.angle,
      loss: observed.loss,
      simLoss: sim.loss,
      exit: observed.exit,
      simExit: sim.exit,
      error: sim.exit - observed.exit,
      seconds: observed.resolved,
      simSeconds: sim.resolved,
    };
    rows.push(row);
    for (const i of range(observed.profile.length)) {
      const { at, speed } = observed.profile[i];
      curves.push({
        sport,
        match,
        player,
        variant,
        matched,
        at,
        speed,
        simSpeed: sim.profile[i].speed,
      });
    }
  }
}
writeFileSync("reports/matched.csv", csvFormat(rows) + "\n");
writeFileSync("reports/turn-profiles.csv", csvFormat(curves) + "\n");
for (const sport of ["Ultimate", "Football"])
  for (const variant of ["run", "early", "maintain"]) {
    const m = rows.filter(
      (r) => r.sport === sport && r.variant === variant && r.matched,
    );
    const timed = m.filter((r) => r.seconds && r.simSeconds);
    console.log(
      sport,
      variant,
      m.length,
      "matched",
      m.filter((r) => r.error > 0.5).length,
      "fast",
      m.filter((r) => r.error < -0.5).length,
      "slow",
      timed.length,
      "timed",
      timed.filter((r) => r.seconds > r.simSeconds).length,
      "shorter",
      "mean exit error",
      mean(m, (r) => r.error),
    );
  }
