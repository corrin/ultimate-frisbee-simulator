import { derive, Locomotion } from "../upstream/disc/src/sim/Locomotion.ts";
import { median, pairs } from "d3";
import { Vector2 } from "three";

// Offline reconstruction only. Input times are 10 Hz clip indices.
// The pinned motor's runtime classifier supplies a gait label, never a velocity.
export function paceOrders({ id, points, orders }) {
  const motor = new Locomotion();
  const p = motor.create({ id });
  const { topSpeed } = derive(p.attr, p.stamina, 0, "sprint");
  return orders.map(([at, x, y], i) => {
    const end = orders[i + 1]?.[0] ?? points.length - 1;
    if (
      !Number.isInteger(end) ||
      !Number.isInteger(at) ||
      at < 0 ||
      end <= at ||
      end >= points.length
    )
      throw Error("Invalid cut window");
    const speeds = pairs(
      points.slice(at, end + 1).map(([x, y]) => {
        if (!Number.isFinite(x) || !Number.isFinite(y))
          throw Error("Incomplete cut track");
        return new Vector2(x, y);
      }),
      (a, b) => 10 * a.distanceTo(b),
    );
    if (!speeds.every(Number.isFinite)) throw Error("Incomplete cut track");
    return [at, id, x, y, motor.classify(p, "run", median(speeds), topSpeed)];
  });
}

export function pacedLane(ref, play) {
  const byPlayer = new Map();
  for (const [t, id, x, y] of play.moves) {
    if (!Number.isInteger(t * 10)) throw Error("Expected a 10 Hz lane cue");
    if (!byPlayer.has(id)) byPlayer.set(id, []);
    byPlayer.get(id).push([t * 10, x, y]);
  }
  const modes = new Map();
  for (const [id, orders] of byPlayer) {
    const points = ref.map((f) => {
      const p = f.players.find((player) => player.id === id);
      return [p.x, p.y];
    });
    for (const [i, , , , mode] of paceOrders({ id, points, orders }))
      modes.set(i + ":" + id, mode);
  }
  const moves = play.moves.map(([t, id, x, y]) => [
    t,
    id,
    x,
    y,
    modes.get(t * 10 + ":" + id),
  ]);
  return { ...play, moves };
}

// Only the lead-in supplies the mock gait. The scored orders stay frozen.
export function defensiveLead(frames, prefix) {
  return inferLead(frames, prefix, (p) => p.team === 1);
}

export function cutterLead(frames, prefix, id) {
  return inferLead(frames, prefix, (p) => p.id === id);
}

function inferLead(frames, prefix, select) {
  if (frames.length !== 11 || prefix.moves.some(([at]) => at !== -1))
    throw Error("Expected one second of lead-in orders");
  const selected = new Set(frames[0].players.filter(select).map((p) => p.id));
  const { moves } = pacedLane(frames, {
    moves: prefix.moves
      .filter(([, id]) => selected.has(id))
      .map(([, ...order]) => [0, ...order]),
  });
  const modes = new Map(moves.map(([, id, , , mode]) => [id, mode]));
  return {
    ...prefix,
    moves: prefix.moves.map(([at, id, x, y, mode]) => [
      at,
      id,
      x,
      y,
      modes.get(id) ?? mode,
    ]),
  };
}
