import { readFileSync, writeFileSync } from "node:fs";
import { csvFormat, groups, mean } from "d3";
import { freshCut } from "./drills.js";
import { turn } from "./turn.js";

const trials = JSON.parse(readFileSync("data/reference/check.json", "utf8"));
if (
  trials.length !== 7 ||
  trials.some(
    (t) =>
      ![2006229, 2006363].includes(t.match) ||
      t.exclude ||
      t.reference.length !== 56,
  )
)
  throw Error("Unexpected independent sample");
const rows = trials.map(({ match, player, band, reference }) => {
  const r = turn(reference);
  const pace = Math.round(r.entry * 2) / 2,
    angle = Math.round(r.angle / 5) * 5;
  const s = turn(freshCut({ pace, angle }));
  // Across the 180 degree seam, +179 and -179 differ by two degrees.
  const matched =
    Math.abs(s.entry - r.entry) <= 0.5 &&
    Math.abs(((s.angle - r.angle + 540) % 360) - 180) <= 15;
  const error = s.exit - r.exit;
  const timing =
    r.resolved && s.resolved ? +(s.resolved - r.resolved).toFixed(1) : null;
  return {
    match,
    player,
    band,
    pace,
    angle,
    entry: r.entry,
    simEntry: s.entry,
    turn: r.angle,
    simTurn: s.angle,
    matched,
    exit: r.exit,
    simExit: s.exit,
    error,
    seconds: r.resolved,
    simSeconds: s.resolved,
    timing,
    result: !matched
      ? "unmatched"
      : Math.abs(error) > 0.5 || Math.abs(timing) > 0.2
        ? "miss"
        : timing === null
          ? "unresolved"
          : "inside",
  };
});
writeFileSync("reports/independent.csv", csvFormat(rows) + "\n");
for (const [match, bands] of groups(
  rows,
  (r) => r.match,
  (r) => r.band,
)) {
  for (const [band, subset] of bands) {
    console.log(
      match,
      band,
      subset.length,
      mean(
        subset.filter((r) => r.matched),
        (r) => r.error,
      ),
    );
  }
}
