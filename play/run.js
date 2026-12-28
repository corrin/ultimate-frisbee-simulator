import { components } from "./disc.js";

// The script clock is external. The motor receives only active orders.
export function run(start, { moves, pass }, engine = components) {
  if (pass.id !== start.holder || moves.some((m) => m[1] === pass.id))
    throw Error("The thrower must hold the pivot");
  const { dt } = engine;
  const team = engine.lineup(start);
  const queue = moves.toSorted((a, b) => a[0] - b[0]);
  const orders = new Map([[pass.id, { id: pass.id, mode: "idle" }]]);
  const frames = [];
  let flight, thrower, event, releaseTime;
  for (
    let step = Math.round((start.t ?? 0) / dt);
    step <= Math.round(4 / dt);
    step++
  ) {
    const t = step * dt;
    while (queue.length && queue[0][0] <= t) {
      const [, id, targetX, targetZ, mode] = queue.shift();
      orders.set(id, { id, targetX, targetZ, mode });
    }
    const players = team.read();
    const pivot = players.find((p) => p.id === pass.id);
    if (!flight && t >= pass.at) {
      thrower = pivot;
      releaseTime = t;
      flight = engine.release(pivot, pass);
      team.release(pass.id);
    }
    const disc = flight?.read() ?? {
      x: pivot.x,
      y: pivot.y,
      height: pivot.height,
    };
    if (flight && !event) {
      const touch = engine.firstReach(players, disc, thrower, t - releaseTime);
      if (touch) event = { ...touch, t, x: disc.x, y: disc.y };
    }
    if (step >= 0 && step % Math.round(0.1 / dt) === 0)
      frames.push({ t, players, disc: event && t > event.t ? null : disc });
    if (event && t >= 1.8 && step % Math.round(0.1 / dt) === 0) break;
    team.advance([...orders.values()], dt);
    if (!event) flight?.advance(dt);
  }
  return { frames, event: event ?? { kind: "Unresolved" }, releaseTime };
}

export function withLeadIn(play, prefix) {
  return { ...play, moves: [...prefix.moves, ...play.moves] };
}

export function cover(play, at) {
  const [_, id, x, y, mode] = play.alternative;
  return { ...play, moves: [...play.moves, [at, id, x, y, mode]] };
}
