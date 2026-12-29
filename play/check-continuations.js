import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { csvFormat, greatest, group, mean, quantile, sum } from "d3";
import { passage } from "./recording.js";
import { scrimmages } from "./ultimate-track.js";
import { continuation, sliceState } from "./motion.js";
import { executeSlice } from "./execute-slice.js";
import { compareOpening } from "./approach-vector.js";

// Compare unsteered runs for 0.4 s at native rates. All methods need a
// common history and a complete adjacent-position check at the end.
function* recordings() {
  for (let n = 1; n <= 20; n++) {
    const clip = "2_" + n;
    const frames = passage({ source: clip, start: 0, velocities: true });
    yield {
      clip,
      dataset: "UFATrack",
      first: 0,
      hz: 10,
      frames,
      firstVector: 0,
      lastVector: frames.length - 1,
    };
  }
  yield* scrimmages();
}

const results = [];
const methods = ["rest", "stride", "stride3", "lastStep", "positions"];
for (const {
  clip,
  dataset,
  first,
  hz,
  frames,
  firstVector,
  lastVector,
} of recordings()) {
  const runs = [];
  const until = Math.min(lastVector - first, frames.length - 2);
  const horizon = 0.4 * hz;
  for (let i = Math.max(2, firstVector - first); i + horizon <= until; i++) {
    const end = i + horizon;
    const untagged = frames.slice(i, end + 1).every((f) => !f.holder);
    const trials = methods.map((method) => {
      const plan = continuation(frames, i, end, method, hz);
      let start, next, final;
      const { contact, shifts } = executeSlice(plan, {
        record(team, at) {
          if (at === i) start = sliceState(team, frames, i, hz);
          if (at === i + 1) next = sliceState(team, frames, i + 1, hz);
          if (at === end) final = sliceState(team, frames, end, hz);
        },
      });
      compareOpening(start, frames, i, method, hz);
      const players = start.map((p) => {
        assert.ok(p.positionError < 1e-8);
        const atEnd = final.find((q) => q.id === p.id);
        const approach = plan.start.players.find((q) => q.id === p.id);
        const outside =
          approach.x < 0 ||
          approach.y < 0 ||
          (hz === 10
            ? approach.x > 109.73 || approach.y > 48.77
            : approach.x > 94 || approach.y > 37);
        return {
          frame: first + i,
          id: p.id,
          miss:
            method === "rest" ? undefined : (p.requestMiss ?? p.velocityError),
          speed: Math.hypot(p.simVx, p.simVy),
          outside,
          startMotion: p.motionError,
          next: next.find((q) => q.id === p.id).positionError,
          position: atEnd.positionError,
          terminalMotion: atEnd.motionError,
        };
      });
      return { method, untagged, players, contact: !!contact, shifts };
    });
    const clear = trials.every((t) => !t.contact && !t.shifts);
    for (const t of trials) runs.push({ ...t, clear });
  }
  for (const [method, trials] of group(runs, (r) => r.method)) {
    const p = trials.flatMap((t) => t.players);
    const clear = trials.filter((t) => t.clear).flatMap((t) => t.players);
    const unheld = trials.filter((t) => t.untagged).flatMap((t) => t.players);
    const free = trials
      .filter((t) => t.untagged && t.clear)
      .flatMap((t) => t.players);
    const worst = greatest(p, (r) => r.position);
    results.push({
      dataset,
      clip,
      hz,
      method,
      windows: trials.length,
      players: p.length,
      miss: mean(p, (r) => r.miss),
      over:
        method === "rest" ? undefined : p.filter((r) => r.miss > 0.5).length,
      outside: p.filter((r) => r.outside).length,
      speed: mean(p, (r) => r.speed),
      startMotion: mean(p, (r) => r.startMotion),
      next: mean(p, (r) => r.next),
      position: mean(p, (r) => r.position),
      p95: quantile(p, 0.95, (r) => r.position),
      terminalMotion: mean(p, (r) => r.terminalMotion),
      worst: worst.position,
      frame: worst.frame,
      id: worst.id,
      contacts: trials.filter((t) => t.contact).length,
      shifts: sum(trials, (t) => t.shifts),
      clear: clear.length,
      clearPosition: mean(clear, (r) => r.position),
      unheld: unheld.length,
      unheldPosition: mean(unheld, (r) => r.position),
      free: free.length,
      freePosition: mean(free, (r) => r.position),
    });
  }
  console.log(
    dataset,
    clip,
    runs.length / methods.length,
    results
      .slice(-methods.length)
      .map((r) => r.position.toFixed(4))
      .join(" "),
  );
}
assert.equal(results.length, 84 * methods.length);
writeFileSync("reports/continuations.csv", csvFormat(results) + "\n");
