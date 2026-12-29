import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { csvFormat, group, least } from "d3";
import { RELEASE_REVIEW } from "./disc.js";
import { releaseMark } from "./release-mark.js";
import { passage } from "./recording.js";
import { passWindow } from "./motion-replay.js";

const frames = passage({ source: "2_5", start: 0, velocities: true });
const rows = [];
for (const release of passWindow(5).passes[0].release) {
  for (const script of ["history", "sprint"]) {
    const trace = releaseMark(frames, script, release);
    for (const samples of group(trace, (p) =>
      [p.type, p.plane, p.hz].join("/"),
    ).values()) {
      const { type, plane, hz } = samples[0];
      const nearest = least(samples, (p) => p.gap);
      const first = samples.find((p) => p.reach);
      const mesh = samples.filter((p) => p.mesh);
      if (mesh.length) {
        assert.ok(
          first?.tick <= mesh[0].tick,
          `Late review on ${script} ${release} ${type} ${plane} ${hz}`,
        );
        if (mesh[0].tick <= 12) assert.equal(first.reach, RELEASE_REVIEW);
      }
      rows.push({
        script,
        release,
        type,
        plane,
        hz,
        review: first?.reach,
        firstTick: first?.tick,
        nearestTick: nearest.tick,
        gap: nearest.gap,
        firstSweep: samples.find((p) => p.swept)?.tick,
        firstMesh: mesh[0]?.tick,
        lastMesh: mesh.at(-1)?.tick,
        overlapTicks: mesh.length,
      });
    }
  }
}
assert.equal(rows.length, 48);
writeFileSync("reports/release-mark.csv", csvFormat(rows) + "\n");
