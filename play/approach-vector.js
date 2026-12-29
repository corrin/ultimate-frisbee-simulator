import { PolynomialRegression } from "ml-regression-polynomial";

export const approachLength = (method) =>
  method === "five" ? 5 : method === "seven" ? 7 : 0;

// Test the UFATrack hypothesis that each 10 Hz vector describes the
// interval ending at its row. Its midpoint is half a sample behind the
// position. Only the incoming track of the same player can supply a fit.
export function approachFrame(frames, at, samples) {
  if (![5, 7].includes(samples) || !Number.isInteger(at) || !frames[at])
    throw Error("Invalid stride history");
  const current = frames[at];
  if (at + 1 < samples) return current;
  const incoming = frames.slice(at + 1 - samples, at + 1);
  const clock = incoming.map((_, i) => i - samples + 0.5);
  const players = current.players.map((player) => {
    const observations = incoming.map((frame) => {
      const p = frame.players.find((p) => p.id === player.id);
      if (p?.team !== player.team || ![p?.vx, p?.vy].every(Number.isFinite))
        throw Error("Incomplete player approach");
      return p;
    });
    const component = (axis) =>
      new PolynomialRegression(
        clock,
        observations.map((p) => p[axis]),
        2,
      ).predict(0);
    return { ...player, vx: component("vx"), vy: component("vy") };
  });
  return { ...current, players };
}

// The recorded vector is always the comparison. Keep the stride request
// separate so failure to reach it cannot look like a successful start.
export function compareOpening(states, frames, at, method) {
  const length = approachLength(method);
  if (!length) return;
  const opening = approachFrame(frames, at, length);
  for (const row of states.slice(0, 14)) {
    if (row.frame !== at) throw Error("Missing opening sample");
    const { vx, vy } = opening.players.find((p) => p.id === row.id);
    row.approachSamples = at + 1 < length ? 1 : length;
    row.requestVx = vx;
    row.requestVy = vy;
    row.requestMiss = Math.hypot(row.simVx - vx, row.simVy - vy);
  }
}
