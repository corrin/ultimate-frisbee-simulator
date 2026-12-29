import { csvFormat } from "d3";
import { Vector2 } from "three";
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

// A centred displacement checks the tracking export offline. It cannot drive a player.
export function positionVelocity(frames, frame, id) {
  if (frame === 0 || frame === frames.length - 1) return null;
  const at = (i) => frames[i].players.find((p) => p.id === id);
  return new Vector2()
    .subVectors(at(frame + 1), at(frame - 1))
    .multiplyScalar(5);
}

export function sliceState(team, frames, frame) {
  const reference = frames[frame];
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
    const check = positionVelocity(frames, frame, id);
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
      positionVx: check?.x ?? null,
      positionVy: check?.y ?? null,
      sourceDifference: check ? Math.hypot(vx - check.x, vy - check.y) : null,
      motionError: check
        ? Math.hypot(check.x - body.vel.x, check.y - body.vel.z)
        : null,
    };
  });
}

// The first half-second before the recording is hypothetical. Only the
// opening velocity supplies direction and speed for each off-disc runner.
function openingLineup(frame, opening, observe) {
  const { holder } = frame;
  const players = frame.players
    .map(({ id, team, x, y }) => ({ id, team, x, y }))
    .sort((a, b) => a.id - b.id);
  const start = { holder, players };
  if (opening === "rest") return { team: lineup(start, true, observe) };
  if (!["projected", "approach"].includes(opening))
    throw Error("Unknown opening");
  const lead = players.map((p) => {
    const { vx, vy } = frame.players.find((q) => q.id === p.id);
    if (![vx, vy].every(Number.isFinite))
      throw Error("Missing opening velocity");
    return p.id === holder ? p : { ...p, x: p.x - vx * 0.5, y: p.y - vy * 0.5 };
  });
  const orders = approachOrders({ holder, players: lead }, start, 5);
  const ticks = 0.5 / standing.dt;
  if (!Number.isInteger(ticks)) throw Error("Incompatible opening clock");
  if (opening === "approach") {
    // Estimate the distance each motor covers accelerating into the play.
    // All placements are chosen before the scored team is created.
    const trial = lineup({ holder, players: lead }, true);
    for (let i = 0; i < ticks; i++) trial.advance(orders, standing.dt);
    for (const body of trial.read()) {
      if (body.id === holder) continue;
      const p = lead.find((q) => q.id === body.id),
        target = players.find((q) => q.id === body.id);
      p.x += target.x - body.x;
      p.y += target.y - body.y;
    }
  }
  const team = lineup({ holder, players: lead }, true, observe);
  let previous,
    contact,
    shifts = 0;
  for (let i = -ticks; i < 0; i++) {
    const t = i * standing.dt;
    const bodies = team.read();
    const hits = team.takeHits();
    contact ??=
      reviewContact(bodies, t, previous) ??
      (hits.length ? { t, ids: [hits[0].a, hits[0].b] } : undefined);
    shifts += team.takePlants().filter((p) => p.shift > 0).length;
    previous = bodies;
    team.advance(orders, standing.dt);
  }
  return { team, previous, contact, shifts };
}

// Offline holder tags constrain pivots only. They cannot establish a legal catch.
// Script boundaries depend on the recording, independent of the viewing window.
export function replaySlice(
  frames,
  start,
  end,
  origin = 0,
  script = "history",
  releaseFrame,
  observe,
  opening = "rest",
) {
  if (!["continuous", "split", "history", "sprint"].includes(script))
    throw Error("Unknown approach script");
  if (
    ![origin, start, end].every(Number.isInteger) ||
    origin < 0 ||
    origin > start ||
    start > end ||
    end >= frames.length
  )
    throw Error("Invalid slice bounds");
  const schedule = Array.isArray(releaseFrame)
    ? releaseFrame
    : releaseFrame === undefined
      ? []
      : [releaseFrame];
  const attempts = [];
  let first = origin;
  for (const at of schedule) {
    if (
      !Number.isInteger(at) ||
      first < 0 ||
      at <= first ||
      at >= frames.length ||
      !frames[first].holder ||
      frames.slice(first, at + 1).some((f) => f.holder !== frames[first].holder)
    )
      throw Error(
        first === origin
          ? "Release outside initial possession"
          : "Release outside successive possession",
      );
    first = frames.findIndex(
      (f, i) => i > at && f.holder !== frames[at].holder,
    );
  }
  let {
    team,
    previous,
    contact,
    shifts = 0,
  } = openingLineup(frames[origin], opening, observe);
  const states = [];
  const ticks = 0.1 / standing.dt;
  if (!Number.isInteger(ticks)) throw Error("Incompatible motor clock");
  let next = origin,
    established,
    released = false,
    orders;
  for (let i = origin; i <= end; i++) {
    const thrower = frames[i].holder;
    if (i > origin && thrower !== frames[i - 1].holder) {
      released = false;
      established = undefined;
    }
    if (i === next) {
      team.replayPivot(released ? undefined : frames[i].holder);
      next = frames.findIndex((f, j) => j > i && f.holder !== frames[i].holder);
      if (next < 0) next = frames.length - 1;
      if (script === "split" && next - i >= 20) next -= 15;
      // End the last half-second order at the change of thrower.
      if ((script === "history" || script === "sprint") && next - i > 5)
        next = i + ((next - i) % 5 || 5);
      if (i < end)
        orders = approachOrders(
          released ? { ...frames[i], holder: undefined } : frames[i],
          frames[next],
          next - i,
        );
    }
    let fired;
    if (schedule.includes(i)) {
      const blocked = team.releaseBlock(thrower, established);
      attempts.push({ frame: i, thrower, blocked });
      if (blocked && !Array.isArray(releaseFrame)) throw Error(blocked);
      if (!blocked) {
        fired = thrower;
        team.release(thrower);
        released = true;
        // Preserve the other thirteen orders until their scheduled change.
        if (i < end) {
          const player = (f) => f.players.find((p) => p.id === thrower);
          orders = orders.map((o) =>
            o.id === thrower
              ? incomingOrder(player(frames[next]), player(frames[i]), next - i)
              : o,
          );
        }
      }
    }
    if (script === "sprint" && i < end)
      for (const order of orders)
        if (order.mode === "run") order.mode = "sprint";
    if (i >= start) states.push(...sliceState(team, frames, i));
    for (let step = 0; step < (i === end ? 1 : ticks); step++) {
      const players = team.read();
      const hits = team.takeHits();
      const t = (i - origin) / 10 + step * standing.dt;
      team.present?.(t, players, step === 0 ? fired : undefined);
      contact ??=
        reviewContact(players, t, previous) ??
        (hits.length ? { t, ids: [hits[0].a, hits[0].b] } : undefined);
      shifts += team.takePlants().filter((p) => p.shift > 0).length;
      previous = players;
      if (i < end) team.advance(orders, standing.dt);
      if (thrower && !released && schedule.length)
        established ??= team.pivot(thrower);
    }
  }
  return { team, states, contact, shifts, attempts };
}

if (import.meta.main) {
  const [source, start, end, script, release, opening] = process.argv.slice(2);
  if (!/^2_([1-9]|1[0-9]|20)$/.test(source))
    throw Error("Expected Q2 source, first and last frame");
  const frames = passage({ source, start: 0, velocities: true });
  const { states, attempts, contact, shifts } = replaySlice(
    frames,
    Number(start),
    Number(end),
    0,
    script,
    !release || release === "-" ? undefined : release.split(",").map(Number),
    undefined,
    opening,
  );
  if (contact || shifts) console.error("Review movement", { contact, shifts });
  for (const a of attempts) if (a.blocked) console.error("Blocked release", a);
  console.log(csvFormat(states));
}
