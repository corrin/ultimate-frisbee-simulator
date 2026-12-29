import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { autoType, csvParse, csvFormat, group, mean } from "d3";
import { d10Approach } from "./d10.js";
import { motionReplay } from "./motion-replay.js";
import { passage } from "./recording.js";

const frames = passage({ source: "2_4", start: 0, velocities: true });
const rows = csvParse(
  readFileSync("reports/d10-sensitivity.csv", "utf8"),
  autoType,
);
const methods = [
  "restart",
  "five",
  "seven",
  "cameraVelocity",
  "cameraPosition",
  "camera",
  "lastStep",
  "positions",
  "cameraHistory",
];
const results = [];
for (const [calibration, sites] of group(rows, (r) => r.calibration)) {
  for (const clock of calibration === "field" ? [0, -1, 1] : [0]) {
    const observed = sites.map(({ frame, x, y }) => ({
      frame: frame + clock,
      x,
      y,
    }));
    for (const { frame, vx, vy } of sites) {
      if (vx === null) continue;
      const first = frame + clock,
        last = Math.min(first + 10, observed.at(-1).frame);
      const fit = d10Approach(4, first, observed);
      assert(Math.hypot(fit.vx - vx, fit.vy - vy) < 1e-5);
      if (last === first) continue;
      for (const start of methods) {
        const trial = motionReplay(
          frames,
          { clip: 4, first, last, start, script: "coast", throws: "tags" },
          observed,
        );
        assert.equal(trial.states.length, 14 * (last - first + 1));
        const [entry, ...next] = trial.states.filter(
          (p) => p.id === 10 && p.capX != null,
        );
        if (!next.length) continue;
        const delta = (p) =>
          Math.hypot(
            p.simX - entry.simX - (p.capX - entry.capX),
            p.simY - entry.simY - (p.capY - entry.capY),
          );
        const early = next.filter((p) => p.frame - first <= 5);
        const check = next.at(-1);
        results.push({
          calibration,
          clock,
          first,
          start,
          at: last,
          simVx: entry.simVx,
          simVy: entry.simVy,
          requestMiss: entry.requestMiss ?? entry.velocityError,
          entryGap: entry.capMotorGap,
          early: early.length,
          earlyGap: mean(early, (p) => p.capMotorGap),
          earlyMotion: mean(early, delta),
          count: next.length,
          meanGap: mean(next, (p) => p.capMotorGap),
          meanMotion: mean(next, delta),
          finalFrame: check.frame,
          finalGap: check.capMotorGap,
          finalMotion: delta(check),
          contact: trial.contact?.t,
          ids: trial.contact?.ids.join("/"),
          shifts: trial.shifts,
        });
      }
    }
  }
}
writeFileSync("reports/d10-starts.csv", csvFormat(results) + "\n");
for (const [method, data] of group(
  results.filter((r) => r.calibration === "field" && r.clock === 0),
  (r) => r.start,
))
  console.log(
    method,
    data.length,
    mean(data, (d) => d.earlyGap),
    mean(data, (d) => d.earlyMotion),
    mean(data, (d) => d.meanGap),
    mean(data, (d) => d.meanMotion),
    data.filter((d) => d.contact != null || d.shifts).length,
  );
