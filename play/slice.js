import { csvFormat } from "d3";
import { lineup, standing } from "./disc.js";
import { passage } from "./recording.js";
import { incomingOrder } from "./receiver.js";
import { reviewContact } from "./run.js";

export function approachOrders(from, to, ticks) {
  return from.players
    .map((p) =>
      p.id === from.holder
        ? { id: p.id, mode: "idle" }
        : incomingOrder(
            to.players.find((q) => q.id === p.id),
            p,
            ticks,
          ),
    )
    .sort((a, b) => a.id - b.id);
}

export function sliceState(team, reference, frame) {
  const bodies = team.catchBodies();
  if (
    bodies.length !== 14 ||
    reference.players.length !== 14 ||
    new Set(reference.players.map((p) => p.id)).size !== 14
  )
    throw Error("Incomplete slice roster");
  return reference.players.map(({ id, x, y, vx, vy }) => {
    const body = bodies.find((b) => b.id === id);
    if (
      !body ||
      ![x, y, vx, vy, body.vel.x, body.vel.z, body.pos.x, body.pos.z].every(
        Number.isFinite,
      )
    )
      throw Error("Missing slice state for player " + id);
    return {
      frame,
      id,
      x,
      y,
      vx,
      vy,
      simX: body.pos.x,
      simY: body.pos.z,
      simVx: body.vel.x,
      simVy: body.vel.z,
      positionError: Math.hypot(x - body.pos.x, y - body.pos.z),
      velocityError: Math.hypot(vx - body.vel.x, vy - body.vel.z),
    };
  });
}

// Offline holder tags constrain pivots only. They cannot establish a legal catch.
// Script boundaries depend on the recording, independent of the viewing window.
export function replaySlice(frames, start, end, origin = 0, split = false) {
  if (
    ![origin, start, end].every(Number.isInteger) ||
    origin < 0 ||
    origin > start ||
    start > end ||
    end >= frames.length
  )
    throw Error("Invalid slice bounds");
  const team = lineup(
    {
      holder: frames[origin].holder,
      players: frames[origin].players
        .map(({ id, team, x, y }) => ({ id, team, x, y }))
        .sort((a, b) => a.id - b.id),
    },
    true,
  );
  const states = [];
  const ticks = 0.1 / standing.dt;
  if (!Number.isInteger(ticks)) throw Error("Incompatible motor clock");
  let next = origin,
    orders,
    previous,
    contact,
    shifts = 0;
  for (let i = origin; i <= end; i++) {
    if (i === next) {
      team.replayPivot(frames[i].holder);
      next = frames.findIndex((f, j) => j > i && f.holder !== frames[i].holder);
      if (next < 0) next = frames.length - 1;
      if (split && next - i >= 20) next -= 15;
      if (i < end) orders = approachOrders(frames[i], frames[next], next - i);
    }
    if (i >= start) states.push(...sliceState(team, frames[i], i));
    for (let step = 0; step < (i === end ? 1 : ticks); step++) {
      const players = team.read();
      const hits = team.takeHits();
      const t = (i - origin) / 10 + step * standing.dt;
      contact ??=
        reviewContact(players, t, previous) ??
        (hits.length ? { t, ids: [hits[0].a, hits[0].b] } : undefined);
      shifts += team.takePlants().filter((p) => p.shift > 0).length;
      previous = players;
      if (i < end) team.advance(orders, standing.dt);
    }
  }
  return { team, states, contact, shifts };
}

if (import.meta.main) {
  const [source, start, end] = process.argv.slice(2);
  if (!/^2_([1-9]|1[0-9]|20)$/.test(source))
    throw Error("Expected Q2 source, first and last frame");
  const frames = passage({ source, start: 0, velocities: true });
  const { states } = replaySlice(frames, Number(start), Number(end));
  console.log(csvFormat(states));
}
