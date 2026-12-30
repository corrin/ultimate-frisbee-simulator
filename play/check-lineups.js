import { writeFileSync } from "node:fs";
import { csvFormat, max, range } from "d3";
import { passage } from "./recording.js";
import { lineupLimits } from "./lineup-limits.js";
import { target } from "./whole-score.js";

export function publishedLimits(clip) {
  const track = passage({ source: "2_" + clip, start: 0 });
  if (track.some((s) => s.players.some((p) => [p.x, p.y].some((m) =>
    Math.abs(Math.round(100 * m) - 100 * m) > 1e-8))))
    throw Error("Check precision of UFATrack coordinates");
  const conflicts = lineupLimits(track).map((r) => {
    // With nearest-centimetre rounding, each axis can gain at most
    // 1 cm between the two players. The film can have larger errors.
    const possible = Math.hypot(Math.abs(r.ax - r.bx) + 0.01, Math.abs(r.ay - r.by) + 0.01);
    const afterRounding = (r.space - possible) / 2;
    return { clip, ...r, afterRounding, persists: afterRounding > target + 1e-12 };
  });
  const frames = (rows) => new Set(rows.map((r) => r.frame)).size;
  return { conflicts, summary: {
    clip, lineups: track.length, affected: frames(conflicts), pairs: conflicts.length,
    persists: frames(conflicts.filter((r) => r.persists)), peak: max(conflicts, (r) => r.required),
  } };
}

if (import.meta.main) {
  const runs = range(1, 21).map(publishedLimits);
  writeFileSync("reports/lineup-limits.csv", csvFormat(runs.flatMap((r) => r.conflicts)) + "\n");
  writeFileSync("reports/lineup-counts.csv", csvFormat(runs.map((r) => r.summary)) + "\n");
}
