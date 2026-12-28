import { csvParse, csvFormat, autoType, mean, quantile, max } from "d3";
import { readFileSync, writeFileSync } from "node:fs";
import { passage } from "./recording.js";
import { playMatchup, matchup } from "./spacing.js";
import { labDefense } from "./lab-contest.js";

const scores = [];
for (const { clip, frame, variant, tracking } of csvParse(
  readFileSync("reports/roster.csv", "utf8"),
  autoType,
)) {
  const source = passage({
    source: "2_" + clip,
    start: frame - 23,
    end: frame,
  });
  const roster = matchup(source, true);
  const ref = source.slice(5);
  const row = { clip, frame, variant, tracking };
  for (const [name, arrival] of [
    ["disc", true],
    ["labDefense", labDefense],
  ]) {
    const run = playMatchup(roster, variant, false, false, "stop", arrival);
    const errors = run.tracks.map((track) =>
      quantile(
        track.map((p, i) => {
          const actual = ref[i].players.find((q) => q.id === p.id);
          return Math.hypot(p.x - actual.x, p.y - actual.y);
        }),
        0.95,
      ),
    );
    row[name] = run.p95;
    row[name + "Team"] = mean(errors);
    row[name + "Worst"] = max(errors);
    row[name + "Entry"] = run.simulated.cutter;
    row[name + "Contact"] = run.contact?.t;
    row[name + "Shifts"] = run.shifts;
  }
  const delta = row.labDefense - row.disc;
  row.result = Math.abs(delta) < 1e-9 ? "tie" : delta < 0 ? "win" : "loss";
  row.review = !!(
    tracking ||
    row.discContact != null ||
    row.labDefenseContact != null ||
    row.discShifts ||
    row.labDefenseShifts
  );
  scores.push(row);
}
writeFileSync("reports/combined-roster.csv", csvFormat(scores) + "\n");
for (const variant of ["direct", "turn"]) {
  const cases = scores.filter((r) => r.variant === variant);
  console.log(
    variant,
    ...["win", "loss", "tie"].map(
      (k) => cases.filter((r) => r.result === k).length,
    ),
  );
  for (const name of ["disc", "labDefense"])
    console.log(
      name,
      mean(cases, (r) => r[name]),
      mean(cases, (r) => r[name + "Team"]),
      cases.filter((r) => r[name + "Entry"] == null).length,
      cases.filter((r) => r[name + "Contact"] != null).length,
      cases.filter((r) => r[name + "Shifts"]).length,
      cases.filter((r) => r.review).length,
    );
}
