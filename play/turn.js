import { Vector2, MathUtils } from "three";
import { range, min } from "d3";

export function angleError(a, b) {
  return Math.abs(MathUtils.euclideanModulo(a - b + 180, 360) - 180);
}

// Bend = sample 15. CUTS.md uses half-second displacements on either side.
export function turn(points) {
  const displacement = (i, j) =>
    new Vector2(...points[j]).sub(new Vector2(...points[i]));
  const incoming = displacement(7, 12),
    outgoing = displacement(18, 23);
  const entry = incoming.length() / 0.5;
  const exit = outgoing.length() / 0.5;
  const heading = (v) =>
    MathUtils.radToDeg(Math.atan2(incoming.cross(v), incoming.dot(v)));
  const angle = heading(outgoing);
  const profile = range(5, 26).map((i) => {
    const v = displacement(i - 1, i + 1);
    return {
      at: (i - 15) / 10,
      speed: v.length() / 0.2,
      progress: heading(v) * Math.sign(angle),
    };
  });
  const samples = profile.filter((p) => p.at >= -0.5 && p.at <= 0.6);
  const slowest = min(samples, (p) => p.speed);
  const crossing = (fraction) =>
    samples.find(
      (p) => p.speed > 0 && p.progress >= fraction * Math.abs(angle),
    );
  const first = crossing(0.25);
  const last = crossing(0.75);
  const duration =
    first &&
    last &&
    first.at > samples[0].at &&
    Math.abs(angle) >= 45 &&
    !samples.some((p) => p.at >= first.at && p.at <= last.at && p.speed === 0)
      ? +(last.at - first.at).toFixed(1)
      : null;
  const resolved =
    duration > 0 &&
    !samples.some((p) => p.at >= first.at && p.at <= last.at && p.speed < 1)
      ? duration
      : null;
  return {
    entry,
    exit,
    angle,
    slowest,
    loss: entry - slowest,
    duration,
    resolved,
    profile,
  };
}

export function compareTurn(recording, run) {
  const r = turn(recording),
    s = turn(run);
  return {
    entryRecorded: r.entry,
    entryRun: s.entry,
    turnRecorded: r.angle,
    turnRun: s.angle,
    lossRecorded: r.loss,
    lossRun: s.loss,
    durationRecorded: r.duration,
    durationRun: s.duration,
    comparable:
      Math.abs(r.entry - s.entry) <= 0.5 &&
      angleError(r.angle, s.angle) <= 15 &&
      r.duration !== null &&
      s.duration !== null,
  };
}
