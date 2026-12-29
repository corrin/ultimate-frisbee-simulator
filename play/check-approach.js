import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { csvFormat, greatest, mean, max, quantile } from "d3";
import { passage } from "./recording.js";
import { replaySlice } from "./motion.js";

const summary = [],
  changed = [],
  extremes = [];
for (let clip = 1; clip <= 20; clip++) {
  const frames = passage({ source: "2_" + clip, start: 0, velocities: true });
  const trials = [];
  const baseline = new Map(),
    flagged = new Set();
  for (const method of ["stride", "five", "seven"]) {
    const starts = [],
      ends = [];
    let contacts = 0,
      shifts = 0,
      earlier = 0,
      mismatches = 0;
    // The common window has enough incoming steps for both fits, a
    // centred check at the start and half a second of recorded play.
    for (let at = 6; at + 5 < frames.length; at++) {
      const result = replaySlice(
        frames,
        at,
        at + 5,
        at,
        "history",
        undefined,
        undefined,
        method,
      );
      assert.equal(result.states.length, 84);
      contacts += Number(!!result.contact);
      shifts += result.shifts;
      if (result.contact || result.shifts) flagged.add(at);
      if (method === "stride") baseline.set(at, result.contact);
      else if (!!result.contact !== !!baseline.get(at)) {
        const event = result.contact ?? baseline.get(at);
        changed.push({
          clip,
          at,
          method,
          change: result.contact ? "added" : "absent",
          t: event.t,
          ids: event.ids.join("/"),
        });
      }
      const first = result.states.slice(0, 14);
      for (const p of first) {
        if (method === "stride") {
          p.approachSamples = 1;
          p.requestVx = p.vx;
          p.requestVy = p.vy;
          p.requestMiss = p.velocityError;
        }
        p.requestCheck = Math.hypot(
          p.positionVx - p.requestVx,
          p.positionVy - p.requestVy,
        );
        const next = frames[at + 1].players.find((r) => r.id === p.id);
        p.nextMiss = Math.hypot(
          p.simVx * 0.1 + p.x - next.x,
          p.simVy * 0.1 + p.y - next.y,
        );
      }
      mismatches += Number(first.some((p) => p.requestMiss > 0.5));
      const line = result.states.slice(-14);
      starts.push(...first);
      ends.push(...line);
      earlier += Number(result.contact?.t < 0);
    }
    assert.equal(earlier, 0);
    const metrics = {
      clip,
      method,
      windows: starts.length / 14,
      players: starts.length,
      requestCheck: mean(starts, (s) => s.requestCheck),
      requestMiss: mean(starts, (s) => s.requestMiss),
      sourceMiss: mean(starts, (s) => s.velocityError),
      motionMiss: mean(starts, (s) => s.motionError),
      motionP95: quantile(starts, 0.95, (s) => s.motionError),
      motionWorst: max(starts, (s) => s.motionError),
      nextMiss: mean(starts, (s) => s.nextMiss),
      maxPosition: max(starts, (s) => s.positionError),
      halfPosition: mean(ends, (s) => s.positionError),
      halfP95: quantile(ends, 0.95, (s) => s.positionError),
      halfMotion: mean(ends, (s) => s.motionError),
      mismatches,
      contacts,
      shifts,
    };
    trials.push({ metrics, starts, ends });
    extremes.push({ clip, method, ...greatest(starts, (s) => s.requestMiss) });
    console.log(
      clip,
      method,
      metrics.motionMiss,
      metrics.halfPosition,
      contacts,
      shifts,
    );
  }
  for (const { metrics, starts, ends } of trials) {
    const clear = starts.filter((p) => !flagged.has(p.frame));
    const finish = ends.filter((p) => !flagged.has(p.frame - 5));
    assert.equal(clear.length, finish.length);
    summary.push({
      ...metrics,
      clearWindows: clear.length / 14,
      clearMotion: mean(clear, (p) => p.motionError),
      clearHalf: mean(finish, (p) => p.positionError),
    });
  }
}
assert.equal(summary.length, 60);
writeFileSync("reports/stride-clock.csv", csvFormat(summary) + "\n");
writeFileSync("reports/stride-limits.csv", csvFormat(extremes) + "\n");
writeFileSync("reports/stride-contact.csv", csvFormat(changed) + "\n");
