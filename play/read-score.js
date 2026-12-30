import { mean, quantile } from "d3";

export const reads = {
  coast: { policy: "coast", name: "Hold course" },
  follow: { policy: "follow", name: "Watch ahead" },
  left: { policy: "left", name: "Check left" },
  right: { policy: "right", name: "Check right" },
  defend: {
    policy: "left",
    variation: { id: 9, policy: "right" },
    name: "Only D9 checks right",
  },
  receive: {
    policy: "follow",
    variation: { id: 10, policy: "left" },
    name: "Only O10 checks left",
  },
};

function pairGap(players) {
  const defender = players.find((p) => p.id === 9),
    cutter = players.find((p) => p.id === 10);
  return Math.hypot(defender.x - cutter.x, defender.y - cutter.y);
}

// A stop frame is available for inspection only. It may coincide with
// a 10 Hz tracking sample even when the 240 Hz replay ends between samples.
export function reviewTime({ contact, shift, touch, ground }) {
  return Math.min(
    contact?.t ?? Infinity,
    shift?.t ?? Infinity,
    touch?.t ?? Infinity,
    ground ?? Infinity,
  );
}

export function trackRead(result, recording, spacing) {
  const rows = [];
  const disputed = reviewTime(result);
  let last;
  for (const f of result.history) {
    if (f.t >= disputed) break;
    last = f;
    const i = Math.round(10 * f.t);
    if (Math.abs(i - 10 * f.t) > 1e-7) continue;
    const reference = recording[i]?.players;
    if (reference?.length !== 14 || f.players.length !== 14)
      throw Error("Missing observation at " + i);
    for (const p of f.players) {
      const r = reference.find((q) => q.id === p.id);
      if (!r || ![r.x, r.y, r.vx, r.vy].every(Number.isFinite))
        throw Error("Invalid tracking sample");
      rows.push({
        t: f.t,
        ...p,
        refX: r.x,
        refY: r.y,
        refVx: r.vx,
        refVy: r.vy,
        positionError: Math.hypot(p.x - r.x, p.y - r.y),
        velocityError: Math.hypot(p.vx - r.vx, p.vy - r.vy),
        gap: spacing(f.players, p),
        referenceGap: spacing(reference, r),
        discDistance: Math.hypot(p.x - f.disc[0], p.y - f.disc[2]),
      });
    }
  }
  return { rows, last };
}

export function scoreRead(result, recording, request) {
  const { history, decisions, contact, ground, touch, shift } = result;
  const { rows, last } = trackRead(result, recording, pairGap);
  if (!rows.length && reviewTime(result) !== 0)
    throw Error("Missing clear play");
  const end = rows.at(-1)?.t;
  const scored = rows.filter((r) => r.t > 0);
  const final = scored.filter((r) => r.t === end);
  const looks = (id) => decisions.filter((d) => d.id === id && d.visual.disc);
  const moves = (id) =>
    decisions.filter((d) => d.id === id && d.action.move === "pursue");
  const sites = final.find((r) => r.id === 10),
    defense = final.find((r) => r.id === 9);
  return {
    rows,
    metrics: {
      through: end,
      contact: contact?.t,
      contactPair: contact?.ids.join(" "),
      reason: contact?.kind,
      shift: shift?.t,
      ground,
      touch: touch?.t,
      seen: decisions.filter((d) => d.visual.disc).length,
      steer: decisions.filter((d) => d.action.move === "pursue").length,
      reach: decisions.filter((d) => d.action.reach).length,
      d9Sight: looks(9)[0]?.delivered,
      d9FirstMove: moves(9)[0]?.delivered,
      d9Views: looks(9).length,
      d9Pursue: moves(9).length,
      o10Sight: looks(10)[0]?.delivered,
      o10FirstMove: moves(10)[0]?.delivered,
      o10Views: looks(10).length,
      o10Pursue: moves(10).length,
      openingVelocity: mean(
        rows.filter((r) => r.t === 0),
        (r) => r.velocityError,
      ),
      requestMiss:
        request &&
        mean(history[0].players, (p) => {
          const target = request.players.find((q) => q.id === p.id);
          return Math.hypot(p.vx - target.vx, p.vy - target.vy);
        }),
      path: mean(scored, (r) => r.positionError),
      p95: quantile(scored, 0.95, (r) => r.positionError),
      endPosition: mean(final, (r) => r.positionError),
      endVelocity: mean(final, (r) => r.velocityError),
      o10Position: sites?.positionError,
      d9Position: defense?.positionError,
      gap: sites?.gap,
      observedGap: sites?.referenceGap,
      gapError: mean(scored, (r) => Math.abs(r.gap - r.referenceGap)),
      o10Disc: sites?.discDistance,
      d9Disc: defense?.discDistance,
      discHeight: last?.disc[1],
    },
  };
}
