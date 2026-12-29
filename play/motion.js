import { Vector2 } from "three";
import { lineup, standing } from "./disc.js";
import { incomingOrder } from "./receiver.js";
import { executeSlice } from "./execute-slice.js";
import {
  approachFrame,
  approachLength,
  compareOpening,
} from "./approach-vector.js";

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

// Before an unobserved approach, the motor starts at rest. A moving
// receiver enters pivot grace at the boundary, not during the run-up.
export function openingLineup(frame, opening) {
  const moving = ["entry", "short", "stride"].includes(opening);
  const holder = moving ? undefined : frame.holder;
  const players = frame.players
    .map(({ id, team, x, y }) => ({ id, team, x, y }))
    .sort((a, b) => a.id - b.id);
  const start = { holder, players };
  if (opening === "rest") return { start };
  if (!moving && !["projected", "approach"].includes(opening))
    throw Error("Unknown opening");
  const seconds = ["entry", "stride"].includes(opening) ? 1.5 : 0.5;
  const lead = players.map((p) => {
    const { vx, vy } = frame.players.find((q) => q.id === p.id);
    if (![vx, vy].every(Number.isFinite))
      throw Error("Missing opening velocity");
    return p.id === holder
      ? p
      : { ...p, x: p.x - vx * seconds, y: p.y - vy * seconds };
  });
  const orders = approachOrders({ holder, players: lead }, start, seconds * 10);
  if (moving) for (const order of orders) order.mode = "sprint";
  const ticks = seconds / standing.dt;
  if (!Number.isInteger(ticks)) throw Error("Incompatible opening clock");
  const preparation = opening === "stride" ? { orders, ticks } : undefined;
  if (opening === "approach" || moving) {
    // Estimate the distance each motor covers accelerating into the play.
    // All placements are chosen before the scored team is created.
    const trial = lineup({ holder, players: lead, preparation }, true);
    if (!preparation)
      for (let i = 0; i < ticks; i++) trial.advance(orders, standing.dt);
    for (const body of trial.read()) {
      if (body.id === holder) continue;
      const p = lead.find((q) => q.id === body.id),
        target = players.find((q) => q.id === body.id);
      const dx = target.x - body.x,
        dy = target.y - body.y;
      p.x += dx;
      p.y += dy;
      if (preparation) {
        // Keep the distance to the aim point identical during calibration
        // and preparation, including the motor's stop radius.
        const order = orders.find((o) => o.id === p.id);
        order.targetX += dx;
        order.targetZ += dy;
      }
    }
  }
  if (preparation) return { start: { players: lead, preparation } };
  return { start: { holder, players: lead }, runUp: { orders, ticks } };
}

// Holder changes supply mock pivot decisions. A tag cannot award a catch.
export function scriptSlice(
  frames,
  origin,
  end,
  script = "history",
  releaseFrame,
  opening = "rest",
) {
  if (!["continuous", "split", "history", "sprint"].includes(script))
    throw Error("Unknown approach script");
  if (
    ![origin, end].every(Number.isInteger) ||
    origin < 0 ||
    origin > end ||
    end >= frames.length
  )
    throw Error("Invalid slice bounds");
  const schedule = Array.isArray(releaseFrame)
    ? releaseFrame
    : releaseFrame === undefined
      ? []
      : [releaseFrame];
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
  const events = [];
  let next = origin;
  const run = (p) =>
    script === "sprint" && p.mode === "run" ? { ...p, mode: "sprint" } : p;
  for (let i = origin; i <= end; i++) {
    const from = frames[i];
    const holder = from.holder;
    const event = { at: i };
    if (i === next) {
      event.pivot = { holder };
      next = frames.findIndex((f, j) => j > i && f.holder !== holder);
      if (next < 0) next = frames.length - 1;
      if (script === "split" && next - i >= 20) next -= 15;
      if ((script === "history" || script === "sprint") && next - i > 5)
        next = i + ((next - i) % 5 || 5);
      if (i < end) {
        event.orders = approachOrders(
          { ...from, holder: undefined },
          frames[next],
          next - i,
        ).map(run);
      }
    }
    if (schedule.includes(i)) {
      const player = (f) => f.players.find((p) => p.id === holder);
      event.release = { thrower: holder, strict: !Array.isArray(releaseFrame) };
      if (i < end)
        event.release.exit = run(
          incomingOrder(player(frames[next]), player(from), next - i),
        );
    }
    if (event.pivot || event.release) events.push(event);
  }
  const samples = approachLength(opening);
  const initial = samples
    ? openingLineup(approachFrame(frames, origin, samples), "stride")
    : openingLineup(frames[origin], opening);
  return { ...initial, origin, end, events };
}

export function replaySlice(
  frames,
  start,
  end,
  origin = 0,
  script = "history",
  releaseFrame,
  observe,
  opening = "rest",
  releaseSupport,
) {
  if (!Number.isInteger(start) || origin > start || start > end)
    throw Error("Invalid slice bounds");
  const plan = scriptSlice(frames, origin, end, script, releaseFrame, opening);
  const states = [];
  const result = executeSlice(plan, {
    observe,
    releaseSupport,
    record: (team, i) => {
      if (i >= start) states.push(...sliceState(team, frames, i));
    },
  });
  if (origin === start) compareOpening(states, frames, origin, opening);
  return { ...result, states };
}
