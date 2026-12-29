import assert from "node:assert/strict";
import { csvFormat, group, mean, quantile, max, greatest, sum } from "d3";
import { writeFileSync } from "node:fs";
import { passage } from "./recording.js";
import { replaySlice } from "./motion.js";

// Every possible half-second restart in the development recordings.
// A continuous replay uses exactly the same orders across overlapping windows.
const rows = [],
  failures = [];
for (const clip of [1, 2, 3, 4, 5]) {
  const frames = passage({ source: "2_" + clip, start: 0, velocities: true });
  const full = replaySlice(
    frames,
    0,
    frames.length - 1,
    0,
    "history",
    undefined,
    undefined,
    "stride",
  );
  const samples = group(full.states, (s) => s.frame);
  for (const opening of [
    "history",
    "rest",
    "approach",
    "short",
    "entry",
    "stride",
  ]) {
    const starts = [],
      ends = [];
    let contacts = 0,
      prior = 0,
      shifts = 0;
    for (let i = 0; i < frames.length - 5; i++) {
      if (opening === "history") {
        starts.push(...samples.get(i));
        ends.push(...samples.get(i + 5));
        continue;
      }
      const r = replaySlice(
        frames,
        i,
        i + 5,
        i,
        "history",
        undefined,
        undefined,
        opening,
      );
      assert.equal(r.states.length, 84);
      starts.push(...r.states.slice(0, 14));
      ends.push(...r.states.slice(-14));
      contacts += Number(!!r.contact);
      prior += Number(r.contact?.t < 0);
      shifts += r.shifts;
    }
    const speed = (s) => s.velocityError;
    const worst = greatest(starts, speed);
    failures.push({ clip, opening, ...worst });
    const byFrame = [...group(starts, (s) => s.frame).values()];
    rows.push({
      clip,
      opening,
      windows: byFrame.length,
      players: starts.length,
      error: mean(starts, speed),
      p95: quantile(starts, 0.95, speed),
      max: max(starts, speed),
      position: mean(starts, (p) => p.positionError),
      maxPosition: max(starts, (p) => p.positionError),
      halfPosition: mean(ends, (p) => p.positionError),
      halfVelocity: mean(ends, speed),
      halfMotion: mean(ends, (p) => p.motionError),
      affected: sum(byFrame, (players) =>
        Number(players.some((p) => p.velocityError > 0.5)),
      ),
      contacts: opening === "history" ? null : contacts,
      prehistory: opening === "history" ? null : prior,
      shifts: opening === "history" ? full.shifts : shifts,
    });
  }
}
assert.equal(rows.length, 30);
writeFileSync("reports/slice-starts.csv", csvFormat(rows) + "\n");
writeFileSync("reports/opening-misses.csv", csvFormat(failures) + "\n");
