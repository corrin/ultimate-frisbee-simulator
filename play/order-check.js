import { max } from "d3";
import { run } from "./run.js";

export function reversedRun(start, scenario, engine) {
  return run(
    { ...start, players: [...start.players].reverse() },
    scenario,
    engine,
  );
}

export function orderCheck(a, b) {
  const reach = (r) => r.diagnosticReach ?? r.event;
  const label = (r) =>
    [reach(r).kind, ...(reach(r).ids ?? []).toSorted((x, y) => x - y)].join(
      " ",
    );
  const change = max(
    a.frames.filter((f) => f.t <= 1.8),
    (f, k) => {
      const other = b.frames[k];
      if (other?.t !== f.t)
        throw Error("Order comparison requires a shared recording clock");
      return max(f.players, (p) => {
        const q = other.players.find((r) => r.id === p.id);
        const delta = Math.hypot(p.x - q.x, p.y - q.y);
        if (!Number.isFinite(delta)) throw Error("Invalid order comparison");
        return delta;
      });
    },
  );
  const unstable =
    change > 1e-9 ||
    label(a) !== label(b) ||
    reach(a).t !== reach(b).t ||
    !!a.review !== !!b.review;
  return {
    unstable,
    change,
    reach: label(a),
    time: reach(a).t,
    reverse: label(b),
    reverseTime: reach(b).t,
  };
}
