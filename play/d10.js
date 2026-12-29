import { PolynomialRegression } from "ml-regression-polynomial";
import marks from "../examples/clip4-sites.json" with { type: "json" };

export const cameraStart = (s) =>
  ["camera", "cameraVelocity", "cameraPosition", "cameraHistory"].includes(s);

export function d10Approach(clip, at, sites = marks) {
  if (clip !== 4) return;
  const rows = sites.filter((p) => p.frame >= at - 4 && p.frame <= at);
  if (
    rows.length !== 5 ||
    rows.some(
      (p, i) => p.frame !== at - 4 + i || ![p.x, p.y].every(Number.isFinite),
    )
  )
    return;
  const { x, y } = rows.at(-1);
  const seconds = rows.map((p) => (p.frame - at) / 10);
  const slope = (key) =>
    new PolynomialRegression(
      seconds,
      rows.map((p) => p[key]),
      1,
    ).coefficients[1];
  return { x, y, vx: slope("x"), vy: slope("y") };
}

export function cameraFrame(frame, start, estimate) {
  const defender = frame.players.find((p) => p.id === 10);
  if (!estimate || !cameraStart(start) || defender?.team !== 1)
    throw Error("D10 needs five uninterrupted camera pairs in clip 4");
  const { x, y, vx, vy } = estimate;
  const request =
    start === "camera" || start === "cameraHistory"
      ? estimate
      : start === "cameraVelocity"
        ? { vx, vy }
        : { x, y };
  return {
    players: frame.players.map((p) =>
      p === defender ? { ...p, ...request } : p,
    ),
  };
}

export function compareD10(states, clip, request, sites = marks) {
  if (clip !== 4) return;
  for (const row of states) {
    if (row.id !== 10) continue;
    const point = sites.find((p) => p.frame === row.frame);
    if (!point) continue;
    row.capX = point.x;
    row.capY = point.y;
    row.capTrackGap = Math.hypot(point.x - row.x, point.y - row.y);
    row.capMotorGap = Math.hypot(point.x - row.simX, point.y - row.simY);
    if (row.frame === states[0].frame && request) {
      const p = request.players.find((p) => p.id === 10);
      row.requestX = p.x;
      row.requestY = p.y;
      row.requestVx = p.vx;
      row.requestVy = p.vy;
      row.approachSamples = request.samples;
      if (request.capFromHistory) row.requestSource = "cap";
      row.requestMiss = Math.hypot(row.simVx - p.vx, row.simVy - p.vy);
    }
  }
}
