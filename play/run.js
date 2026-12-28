import { components } from "./disc.js";

// Grounded lane only. Contact needs adjudication before a reach can count.
function reviewContact(players, t) {
  if (players.some((p) => !Number.isFinite(p.radius) || p.radius <= 0))
    throw Error("Missing player collision radius");
  for (const [i, a] of players.entries()) {
    for (let j = i + 1; j < players.length; j++) {
      const b = players[j];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (distance < a.radius + b.radius)
        return { kind: "Review contact", ids: [a.id, b.id], t, distance };
    }
  }
}

// The script clock is external. The motor receives only active orders.
export function run(start, { moves, pass }, engine = components) {
  if (pass.id !== start.holder || moves.some((m) => m[1] === pass.id))
    throw Error("The thrower must hold the pivot");
  const { dt } = engine;
  const team = engine.lineup(start);
  const queue = moves.toSorted((a, b) => a[0] - b[0]);
  const orders = new Map([[pass.id, { id: pass.id, mode: "idle" }]]);
  const frames = [];
  let flight, thrower, event, releaseTime, contact;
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
    if (!event) contact ??= reviewContact(players, t);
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
    if (team.present && step % 2 === 0)
      team.present(t, event && t > event.t ? null : disc, !flight);
    if (step >= 0 && step % Math.round(0.1 / dt) === 0)
      frames.push({ t, players, disc: event && t > event.t ? null : disc });
    if (event && t >= 1.8 && step % Math.round(0.1 / dt) === 0) break;
    team.advance([...orders.values()], dt);
    if (!event) flight?.advance(dt);
  }
  return {
    frames,
    event: contact ?? event ?? { kind: "Unresolved" },
    diagnosticReach: contact ? event : undefined,
    releaseTime,
  };
}

export function withLeadIn(play, prefix) {
  return { ...play, moves: [...prefix.moves, ...play.moves] };
}

export function cover(play, at) {
  const [_, id, x, y, mode] = play.alternative;
  return {
    ...play,
    moves: [
      ...play.moves.filter((m) => m[1] !== id || m[0] <= at),
      [at, id, x, y, mode],
    ],
  };
}
