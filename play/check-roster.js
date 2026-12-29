import { csvParse, autoType, csvFormat, max } from "d3";
import { readFileSync, writeFileSync } from "node:fs";
import { passage } from "./recording.js";
import { matchup, playMatchup } from "./spacing.js";

const modes = new Map([
  ["stops", ["team", "stops-roster"]],
  ["finish", ["finish", "finish-roster"]],
  ["baseline", ["stop", "roster"]],
]);
const [braking, report] = modes.get(process.argv[2] ?? "baseline");
const rows = [];
const read = (name) =>
  csvParse(readFileSync("reports/" + name + ".csv", "utf8"), autoType);
const flags = read("ufa-flags");
for (const { clip, frame, id, defense, variant } of read("spacing")) {
  if (!["direct", "turn"].includes(variant)) continue;
  const source = passage({
    source: "2_" + clip,
    start: frame - 23,
    end: frame,
  });
  const roster = matchup(source, true);
  const tracking = flags.some(
    (f) => f.clip === clip && f.frame >= frame - 18 && f.frame <= frame,
  );
  const pair = playMatchup(roster.slice(0, 2), variant, false, false, braking);
  const full = playMatchup(roster, variant, false, false, braking);
  const delta = (a, b) =>
    max(a, (track, k) =>
      max(track, (p, i) => Math.hypot(p.x - b[k][i].x, p.y - b[k][i].y)),
    );
  const change = delta(pair.tracks, full.tracks);
  const review = !!(
    tracking ||
    pair.contact ||
    full.contact ||
    pair.shifts ||
    full.shifts
  );
  rows.push({
    clip,
    frame,
    id,
    defense,
    holder: source[5].holder,
    variant,
    tracking,
    review,
    pairContact: pair.contact?.t,
    contact: full.contact?.t,
    first: full.contact?.ids.join("/"),
    pairShifts: pair.shifts,
    shifts: full.shifts,
    firstShift: full.shifted[0]?.id,
    shiftTime: full.shifted[0]?.t,
    shiftMetres: full.shifted[0]?.shift,
    change,
    pairGap: pair.simulated.gap,
    fullGap: full.simulated.gap,
    recorded: full.recorded.gap,
    pairEntry: pair.simulated.cutter,
    entry: full.simulated.cutter,
  });
}
writeFileSync("reports/" + report + ".csv", csvFormat(rows) + "\n");
for (const v of ["direct", "turn"]) {
  const group = rows.filter((r) => r.variant === v);
  for (const check of ["tracking", "review", "shifts", "change", "pairShifts"])
    console.log(v, check, group.filter((r) => r[check]).length);
  console.log(
    "contacts",
    group.filter((r) => r.contact != null).length,
    "pair",
    group.filter((r) => r.pairContact != null).length,
  );
}
