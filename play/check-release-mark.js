import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { csvFormat, group, least } from "d3";
import { RELEASE_REVIEW } from "./disc.js";
import { releaseMark } from "./release-mark.js";
import { passage } from "./recording.js";
import { passWindow } from "./motion-replay.js";

const frames = passage({ source: "2_5", start: 0, velocities: true });
const compare = process.argv.includes("--starts");
const methods = compare ? ["stride3", "lastStep", "positions"] : ["stride"];
const rows = [],
  starts = [];
for (const opening of methods)
  for (const release of passWindow(5).passes[0].release) {
    console.log(opening, release, starts.length, rows.length);
    for (const script of ["history", "sprint"]) {
      for (let origin = compare ? 1 : 0; origin < release; origin++)
        for (const warm of [false, true])
          for (const pair of [false, true]) {
            const { rows: trace, start } = releaseMark(
              frames,
              script,
              release,
              origin,
              warm,
              pair,
              opening,
            );
            starts.push(start);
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
                if (mesh[0].tick <= 12)
                  assert.equal(first.reach, RELEASE_REVIEW);
              }
              rows.push({
                ...start,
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
  }
assert.equal(starts.length, compare ? 936 : 336);
assert.equal(rows.length, starts.filter((p) => !p.blocked).length * 8);
writeFileSync(
  compare ? "reports/mark-approach.csv" : "reports/mark-starts.csv",
  csvFormat(starts) + "\n",
);
writeFileSync(
  compare ? "reports/release-approach.csv" : "reports/release-mark.csv",
  csvFormat(rows, rows.length ? undefined : [
    ...Object.keys(starts[0]), "type", "plane", "hz", "review", "firstTick", "nearestTick",
    "gap", "firstSweep", "firstMesh", "lastMesh", "overlapTicks",
  ]) + "\n",
);
