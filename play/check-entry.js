import { csvParse, autoType, csvFormat, mean, min, quantile } from "d3";
import { readFileSync, writeFileSync } from "node:fs";
import { passage, canLead } from "./recording.js";
import { matchup, playMatchup } from "./spacing.js";

const rows = [];
const flags = csvParse(readFileSync("reports/ufa-flags.csv", "utf8"), autoType);
for (const { clip, frame, id, flagged, variant } of csvParse(
  readFileSync("reports/spacing.csv", "utf8"),
  autoType,
)) {
  if (variant !== "turn") continue;
  const cases = [];
  for (const lead of [5, 15]) {
    if (frame < 18 + lead) continue;
    const source = passage({
      source: "2_" + clip,
      start: frame - 18 - lead,
      end: frame,
    });
    if (!canLead(source, id)) continue;
    const pair = matchup(source);
    const tracking = flags.some(
      (f) =>
        f.clip === clip &&
        pair.some((r) => r.order.id === f.id) &&
        f.frame >= frame - 18 - lead + 5 &&
        f.frame <= frame,
    );
    const ref = pair[0].samples;
    const point = ref.at(-1);
    const distance = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
    for (const sprint of [false, true])
      for (const braking of ["stop", "arrival", "native"]) {
        const run = playMatchup(pair, "turn", true, sprint, braking);
        const track = run.tracks[0];
        cases.push({
          clip,
          frame,
          id,
          tracking,
          lead,
          sprint,
          braking,
          contact: run.contact?.t,
          shifts: run.shifts,
          cutExits: run.cutExits.length,
          firstExit: run.cutExits[0]?.t,
          recorded: run.recorded.cutter,
          entry: run.simulated.cutter,
          closest: min(track, (p) => distance(p, point)),
          entrySpeed: track[0].speed,
          peakSpeed: Math.max(...track.map((p) => p.speed)),
          startError: distance(track[0], ref[0]),
          p95: quantile(
            track.map((p, i) => distance(p, ref[i])),
            0.95,
          ),
          gapError: run.error,
        });
      }
  }
  const review =
    flagged || cases.some((c) => c.tracking || c.contact != null || c.shifts || c.cutExits);
  const shared = cases.length === 12 && !review;
  rows.push(...cases.map((c) => ({ ...c, review, shared })));
}
writeFileSync("reports/cutter-entry.csv", csvFormat(rows) + "\n");
for (const lead of [5, 15])
  for (const sprint of [false, true])
    for (const braking of ["stop", "arrival", "native"]) {
      const series = rows.filter(
        (c) => c.lead === lead && c.sprint === sprint && c.braking === braking,
      );
      const shared = series.filter((c) => c.shared);
      console.log(
        lead,
        sprint,
        braking,
        series.filter((c) => c.entry == null).map((c) => c.frame),
        shared.length,
        mean(shared, (c) => c.p95),
        mean(shared, (c) => c.gapError),
        series.filter((c) => c.shifts).length,
      );
    }
