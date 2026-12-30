import { least, mean, quantile } from "d3";
import { approachOrders } from "./motion.js";

export const cutRoles = {
  free: "Visual responses only",
  receiver: "Receiver cuts",
  defender: "Defender cuts",
  pair: "Both cut",
};

export function matchPair(players, receiver) {
  const r = players.find((p) => p.id === receiver);
  if (!r || r.team !== 0) throw Error("Missing receiver");
  const opponent = least(
    players.filter((p) => p.team !== r.team),
    (p) => Math.hypot(p.x - r.x, p.y - r.y),
  );
  if (!opponent) throw Error("Missing opponent");
  return { receiver, defender: opponent.id };
}

// This script is written outside the game. The only output for a given
// instant is a current movement request for each scripted runner.
export function mockCuts(frames, pair, role) {
  if (role === "free") return;
  if (!Object.hasOwn(cutRoles, role)) throw Error("Unknown cut assignment");
  const scripts = [];
  for (let i = 0; i < frames.length - 1; i += 5) {
    const end = Math.min(i + 5, frames.length - 1);
    const moves = new Map();
    const from = frames[i].players.filter((p) =>
      role === "pair"
        ? p.id === pair.receiver || p.id === pair.defender
        : p.id === pair[role],
    );
    if (from.length !== (role === "pair" ? 2 : 1))
      throw Error("Missing cutter");
    for (const p of approachOrders({ players: from }, frames[end], end - i)) {
      moves.set(p.id, { x: p.targetX, y: p.targetZ, speed: p.desiredSpeed });
    }
    scripts.push(moves);
  }
  const end = (frames.length - 1) / 10;
  return (t) => (t >= 0 && t < end ? scripts[Math.floor(t * 2)] : undefined);
}

export function cutReview(rows, pair, through) {
  const points = (id) =>
    rows.filter((r) => r.id === id && r.t > 0 && r.t <= through);
  const receiver = points(pair.receiver),
    defender = points(pair.defender);
  if (receiver.length !== defender.length) throw Error("Unmatched observation");
  const pairGap = receiver.map((p, i) => {
    const q = defender[i];
    if (p.t !== q.t) throw Error("Unmatched observation");
    const gap = Math.hypot(p.x - q.x, p.y - q.y);
    const recorded = Math.hypot(p.refX - q.refX, p.refY - q.refY);
    return { t: p.t, gap, recorded, error: Math.abs(gap - recorded) };
  });
  const error = (r) => r.positionError;
  const path = (list) => [
    mean(list, error),
    quantile(list, 0.5, error),
    quantile(list, 0.95, error),
    list.at(-1)?.positionError,
  ];
  const [receiveMean, receiveMedian, receiveP95, receiveLast] = path(receiver);
  const [defendMean, defendMedian, defendP95, defendLast] = path(defender);
  return {
    common: through,
    teamMean: mean(
      rows.filter((r) => r.t > 0 && r.t <= through),
      error,
    ),
    receiveMean,
    receiveMedian,
    receiveP95,
    receiveLast,
    defendMean,
    defendMedian,
    defendP95,
    defendLast,
    gap: pairGap.at(-1)?.gap,
    recordedGap: pairGap.at(-1)?.recorded,
    gapError: mean(pairGap, (d) => d.error),
  };
}
