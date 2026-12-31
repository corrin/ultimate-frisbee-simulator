import { closestGap } from "./control.js";
import { components, RELEASE_REVIEW } from "./disc.js";
import { catchScreen } from "./contact.js";

// Grounded lane only. Contact needs adjudication before a reach can count.
export function reviewContact(players, t, previous) {
  const prior = previous && new Map(previous.map((p) => [p.id, p]));
  if (
    prior &&
    (prior.size !== players.length || players.some((p) => !prior.has(p.id)))
  )
    throw Error("Contact roster changed");
  if (
    players.some(
      (p) => ![p.x, p.y, p.radius].every(Number.isFinite) || p.radius <= 0,
    )
  )
    throw Error("Missing player collision radius or position");
  for (const [i, a] of players.entries()) {
    for (let j = i + 1; j < players.length; j++) {
      const b = players[j];
      const distance = prior
        ? closestGap(prior.get(a.id), prior.get(b.id), a, b)
        : Math.hypot(a.x - b.x, a.y - b.y);
      if (distance < a.radius + b.radius)
        return { kind: "Review contact", ids: [a.id, b.id], t, distance };
    }
  }
}

// The script clock is external. The motor receives only active orders.
export function run(
  start,
  { moves, pass, gestures = [] },
  engine = components,
  { inspect = false, sampleFlight, samplePlayers } = {},
) {
  if (pass.id !== start.holder || moves.some((m) => m[1] === pass.id))
    throw Error("The thrower must hold the pivot");
  const { dt } = engine;
  const team = engine.lineup(start);
  const feedback = engine.reactions?.();
  const actions = gestures.toSorted((a, b) => a[0] - b[0]);
  const queue = moves.toSorted((a, b) => a[0] - b[0]);
  const orders = new Map([[pass.id, { id: pass.id, mode: "idle" }]]);
  const frames = [];
  const impacts = [];
  const plants = [];
  const cutExits = [];
  const coverWatch = team.watchCover?.();
  let screen;
  const ticks = [];
  let established, attempt, previous;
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
    while (actions.length && actions[0][0] <= t) {
      if (attempt || !team.gesture)
        throw Error("O7 cannot fake without a held grip");
      team.gesture(actions.shift()[1]);
    }
    const players = team.read();
    samplePlayers?.(t, players);
    for (const plant of team.takePlants?.() ?? []) plants.push({ ...plant, t });
    for (const e of team.takeCutExits?.() ?? []) cutExits.push({ ...e, t });
    if (inspect) ticks.push({ t, players });
    if (!event) {
      const hits = team.takeHits?.() ?? [];
      for (const hit of hits) impacts.push({ ...hit, t });
      contact ??= reviewContact(players, t, previous);
      previous = players;
      if (!contact && hits.length)
        contact = { kind: "Review contact", ids: [hits[0].a, hits[0].b], t };
      if (contact && t < pass.at) coverWatch?.sample();
    }
    const pivot = players.find((p) => p.id === pass.id);
    if (!attempt) established ??= team.pivot(pass.id);
    if (!attempt && t >= pass.at) {
      const blocked = team.releaseBlock(pass.id, established);
      attempt = { t, blocked, pivot: team.pivot(pass.id) };
      if (blocked) event = { kind: "Failed release", reason: blocked, t };
      else {
        thrower = pivot;
        releaseTime = t;
        flight = (team.releaseFlight ?? engine.release)(pivot, pass);
        attempt.handoff = flight.handoff;
        team.release(pass.id);
      }
    }
    const disc = flight?.read() ??
      team.heldDisc?.() ?? {
        x: pivot.x,
        y: pivot.y,
        height: pivot.height,
      };
    if (feedback && !event && step >= 0 && step % Math.round(0.1 / dt) === 0) {
      const order = feedback.sample(t, players, disc, team.throwingHand?.());
      if (order) orders.set(order.id, order);
    }
    if (!event && feedback?.onPlant && team.planted(1)) {
      const recovery = feedback.onPlant(t);
      if (recovery) orders.set(1, recovery);
    }
    if (flight && !event) {
      sampleFlight?.({
        t,
        disc,
        players,
        velocity: flight.catchVelocity(),
        bodies: team.catchBodies(),
      });
      const touch = engine.firstReach(players, disc, thrower, t - releaseTime);
      if (touch) event = { ...touch, t, x: disc.x, y: disc.y };
      if (touch?.ids && contact && touch.kind !== RELEASE_REVIEW)
        screen = catchScreen(players, disc, impacts, t, thrower.team);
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
    defense: feedback?.defense,
    log: feedback?.log,
    attempt,
    frames,
    impacts,
    plants,
    cutExits,
    review: contact
      ? {
          ticks: inspect
            ? ticks
                .filter((f) => Math.abs(f.t - contact.t) <= 0.4 + 1e-9)
                .map(({ t, players }) => ({
                  t,
                  players: contact.ids.map((id) =>
                    players.find((p) => p.id === id),
                  ),
                }))
            : undefined,
          pickMatchups: coverWatch ? [...coverWatch.candidates] : undefined,
          catchScreen: screen,
        }
      : undefined,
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
