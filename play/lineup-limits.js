import { lineup } from "./disc.js";
import { target } from "./whole-score.js";

// Even if both players use the whole allowance in opposite directions,
// their grounded centres must still clear the motor's two contact radii.
export function lineupLimits(track, start = 0) {
  const roster = lineup({ players: track[0].players }).read();
  const radii = new Map(roster.map((p) => [p.id, p.radius]));
  if (radii.size !== 14 || roster.some((p) => !(p.radius > 0)))
    throw Error("Missing seven-a-side contact radii");
  const conflicts = [];
  for (const [index, { players, t }] of track.entries()) {
    if (!Number.isFinite(t) || players.length !== 14 || new Set(players.map((p) => p.id)).size !== 14 ||
      players.some((p) => !radii.has(p.id) || !Number.isFinite(p.x) || !Number.isFinite(p.y)))
      throw Error("Missing recorded centres");
    if (t < 0) continue;
    for (const [i, a] of players.entries()) for (const b of players.slice(i + 1)) {
      const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y);
      const space = radii.get(a.id) + radii.get(b.id);
      const gap = Math.hypot(dx, dy);
      const required = (space - gap) / 2;
      if (required <= target + 1e-12) continue;
      const label = (p) => (p.team === 1 ? "D" : "O") + p.id;
      conflicts.push({ frame: start + index, t, a: label(a), b: label(b),
        ax: a.x, ay: a.y, bx: b.x, by: b.y, gap, space, required });
    }
  }
  return conflicts;
}
