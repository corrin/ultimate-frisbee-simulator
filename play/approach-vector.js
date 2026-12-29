import { PolynomialRegression } from "ml-regression-polynomial";

export const positionStart = (method) =>
  method === "positions" || method === "lastStep";
const samplesByMethod = new Map([
  ["positions", 3],
  ["lastStep", 2],
  ["five", 5],
  ["seven", 7],
]);
export const approachLength = (method) => samplesByMethod.get(method) ?? 0;

// A start inferred without later rows can only use past positions. Both
// tracking exports include two later positions in most velocity samples.
export function positionFrame(frames, at, samples = 3, hz = 10) {
  if (
    ![2, 3].includes(samples) ||
    ![10, 15].includes(hz) ||
    !Number.isInteger(at) ||
    at < 1 ||
    !frames[at]
  )
    throw Error("A position start needs at least one earlier frame");
  const history = frames.slice(Math.max(0, at - samples + 1), at + 1);
  const { t, players } = history.at(-1);
  const clock = history.map((f, i) => {
    const time = (i - history.length + 1) / hz;
    const ids = new Set(f.players.map((p) => p.id));
    if (
      f.players.length !== 14 ||
      ids.size !== 14 ||
      f.players.some(
        (p) =>
          !Number.isInteger(p.id) ||
          p.id < 1 ||
          p.id > 14 ||
          ![0, 1].includes(p.team),
      ) ||
      f.players.filter((p) => p.team === 1).length !== 7 ||
      !Number.isFinite(f.t) ||
      Math.abs(f.t - t - time) > 1e-8
    )
      throw Error("Missing frame or player before the slice");
    return time;
  });
  return {
    t,
    players: players.map(({ id, team, x, y }) => {
      const points = history.map((f) => {
        const point = f.players.find((p) => p.id === id);
        if (
          point?.team !== team ||
          ![point?.x, point?.y].every(Number.isFinite)
        )
          throw Error("Incomplete player position history");
        return point;
      });
      const velocity = (axis) =>
        new PolynomialRegression(
          clock,
          points.map((p) => p[axis]),
          clock.length - 1,
        ).coefficients[1];
      return { id, team, x, y, vx: velocity("x"), vy: velocity("y") };
    }),
  };
}

// The exported vector spans up to five intervals centred half a frame
// before its row. These fits are retrospective replay controls.
export function approachFrame(frames, at, samples, hz = 10) {
  if (samples === 2 || samples === 3)
    return positionFrame(frames, at, samples, hz);
  if (hz !== 10) throw Error("Unsupported stride history clock");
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
export function compareOpening(states, frames, at, method, hz = 10) {
  const length = approachLength(method);
  if (!length) return;
  const opening = approachFrame(frames, at, length, hz);
  for (const row of states.slice(0, 14)) {
    if (row.frame !== at) throw Error("Missing opening sample");
    const { vx, vy } = opening.players.find((p) => p.id === row.id);
    row.approachSamples =
      length <= 3 ? Math.min(length, at + 1) : at + 1 < length ? 1 : length;
    row.requestVx = vx;
    row.requestVy = vy;
    row.requestMiss = Math.hypot(row.simVx - vx, row.simVy - vy);
  }
}
