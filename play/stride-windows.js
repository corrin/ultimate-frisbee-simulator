import { greatest } from "d3";

// Compare the same 100 ms of movement on each clock. Only the windows
// between two roster sightings have measured endpoints on the field.
export function strideWindows(score, id) {
  const { summary: { hz }, ticks, lineups } = score;
  const stride = hz / 10;
  if (![120, 240].includes(hz) || !Number.isInteger(id) || id < 1 || id > 14)
    throw Error("Invalid UFA stride comparison");

  function windows(rows, span) {
    const points = rows.map(({ t, errors }) => {
      const p = errors.find((q) => q.id === id);
      if (![t, p?.dx, p?.dy].every(Number.isFinite)) throw Error("Missing UFA runner");
      return { t, x: p.dx, y: p.dy };
    });
    return points.slice(span).map((b, i) => {
      const a = points[i], dt = b.t - a.t;
      if (Math.abs(dt - 0.1) > 1e-9) throw Error("Incomplete 100 ms interval");
      const error = Math.hypot(b.x - a.x, b.y - a.y);
      return { start: a.t, end: b.t, gap: span === 1 ? error / dt : error * 10 };
    });
  }
  const motor = windows(ticks, stride), roster = windows(lineups, 1);
  const sampled = greatest(roster, (p) => p.gap);
  const rolling = greatest(motor, (p) => p.gap);
  const worst = !sampled || (rolling && rolling.gap > sampled.gap + 1e-9) ? rolling : sampled;
  return { first: motor[0], firstPair: roster[0], sampled, rolling, worst };
}
