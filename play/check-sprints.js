import { writeFileSync } from "node:fs";
import { csvFormat, greatest, range } from "d3";
import { derive } from "../upstream/disc/src/sim/move/Attributes.ts";
import { lineup } from "./disc.js";
import { passage } from "./recording.js";
import cameras from "../examples/pass-cameras.json" with { type: "json" };
import sky from "../examples/sky-sights.json" with { type: "json" };

// A free cutter on a flat pitch, ordinary sprint steps only. Locomotion's
// hard plant, jump, recovery, contact and anchoring have different dynamics.
export function sprintBudget() {
  const [{ attr }] = lineup({ players: [{ id: 9, x: 0, y: 0, team: 0, facing: 0 }] }).catchBodies();
  const { accelMax, brakeMax, gripMax } = derive(attr, 100, 0, "sprint");
  const ellipse = Math.max(accelMax, brakeMax, gripMax);
  // solveGround can lower the speed ceiling by 3 m/s². The radial
  // term in squared velocity change then contributes at most (3 dt)².
  return { ellipse, rate: Math.hypot(ellipse, 3), snap: 0.02 };
}

function roundedChange(x, y) {
  // Four endpoints can each move by 5 mm per axis. Consecutive
  // intervals share a reading with twice the weight.
  return Math.hypot(Math.max(0, Math.abs(x) - 0.2), Math.max(0, Math.abs(y) - 0.2));
}

export function afterReception() {
  const { offset } = cameras.find((p) => p.clip === sky.clip);
  const start = Math.ceil((sky.takeoff[1] + 1 - offset) / 3);
  const end = Math.floor((sky.landing[0] - 1 - offset) / 3);
  const track = passage({ source: "2_" + sky.clip, start, end });
  const rows = [];
  for (let frame = start; frame + 2 <= end; frame++) {
    const trio = track.slice(frame - start, frame - start + 3);
    if (!trio.every((r) => r.holder === sky.id)) continue;
    const [a, b, c] = trio.map((r) => r.players.find((p) => p.id === sky.id));
    const dx = 10 * (c.x - 2 * b.x + a.x), dy = 10 * (c.y - 2 * b.y + a.y);
    rows.push({ clip: sky.clip, id: sky.id, frame, start: offset + 3 * frame,
      end: offset + 3 * (frame + 2), dx, dy, error: Math.hypot(dx, dy) / 2,
      rounded: roundedChange(dx, dy) / 2 });
  }
  return rows;
}

export function sprintLimits(clip) {
  const track = passage({ source: "2_" + clip, start: 0 });
  const { rate, snap } = sprintBudget();
  const conflicts = [];
  let samples = 0;
  for (const { players } of track) players.sort((a, b) => a.id - b.id);
  for (const skip of [1, 2]) for (let f = 0; f + skip + 1 < track.length; f++) {
    const slice = track.slice(f, f + skip + 2);
    for (const p of slice[0].players) {
      const { id, team } = p;
      if (slice.some((r, i) => (i < slice.length - 1 && r.holder === id) ||
          r.players[id - 1].team !== team)) continue;
      const received = slice.at(-1).holder === id;
      const runner = slice.map((r) => r.players[id - 1]);
      if (runner.some((r) => r.id !== id || [r.x, r.y].some((m) =>
        Math.abs(100 * m - Math.round(100 * m)) > 1e-8)))
        throw Error("Expected UFATrack positions rounded to centimetres");
      const [a, b] = runner, c = runner[skip], d = runner[skip + 1];
      const vx = (b.x - a.x) * 10, vy = (b.y - a.y) * 10;
      const ux = (d.x - c.x) * 10, uy = (d.y - c.y) * 10;
      const change = Math.hypot(ux - vx, uy - vy);
      // Across any gap containing a stop, bound the way in to the first
      // zero and out from the last zero. Only the way in needs snap slack.
      const allowed = rate * skip / 10 + snap;
      const error = (change - allowed) / 2;
      samples++;
      if (error <= 0.5 + 1e-12) continue;
      const rounded = (roundedChange(ux - vx, uy - vy) - allowed) / 2;
      conflicts.push({ clip, id, team, received, first: f, second: f + skip, vx, vy, ux, uy,
        change, allowed, error, rounded, persists: rounded > 0.5 + 1e-12 });
    }
  }
  const count = (rows) => new Set(rows.map((r) => r.first + "/" + r.id)).size;
  const worst = greatest(conflicts, (r) => r.error);
  return { conflicts, summary: { clip, samples, conflicts: conflicts.length, starts: count(conflicts),
    persists: count(conflicts.filter((r) => r.persists)), id: worst?.id, first: worst?.first,
    second: worst?.second, peak: worst?.error } };
}

if (import.meta.main) {
  const data = range(1, 21).map(sprintLimits);
  console.log(sprintBudget());
  writeFileSync("reports/sprint-air.csv", csvFormat(afterReception()) + "\n");
  writeFileSync("reports/sprint-limits.csv", csvFormat(data.flatMap((p) => p.conflicts)) + "\n");
  writeFileSync("reports/sprint-counts.csv", csvFormat(data.map((p) => p.summary)) + "\n");
}
