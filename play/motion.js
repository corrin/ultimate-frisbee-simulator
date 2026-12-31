import { Vector2 } from "three";
import { lineup, standing } from "./disc.js";
import { incomingOrder } from "./receiver.js";
import { executeSlice } from "./execute-slice.js";
import {
  approachFrame,
  approachLength,
  compareOpening,
  positionStart,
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
export function positionVelocity(frames, frame, id, hz = 10) {
  if (frame === 0 || frame === frames.length - 1) return null;
  const at = (i) => frames[i].players.find((p) => p.id === id);
  return new Vector2()
    .subVectors(at(frame + 1), at(frame - 1))
    .multiplyScalar(hz / 2);
}

export function sliceState(team, frames, frame, hz = 10) {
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
    const excluded = hz === 15 && reference.excludedVelocity;
    if (
      !body ||
      (excluded
        ? vx !== undefined || vy !== undefined
        : ![vx, vy].every(Number.isFinite)) ||
      ![x, y, body.vel.x, body.vel.z, body.pos.x, body.pos.z].every(
        Number.isFinite,
      )
    )
      throw Error("Missing slice state for player " + id);
    const check = positionVelocity(frames, frame, id, hz);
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
      velocityError: excluded
        ? null
        : Math.hypot(vx - body.vel.x, vy - body.vel.z),
      positionVx: check?.x ?? null,
      positionVy: check?.y ?? null,
      sourceDifference:
        check && !excluded ? Math.hypot(vx - check.x, vy - check.y) : null,
      motionError: check
        ? Math.hypot(check.x - body.vel.x, check.y - body.vel.z)
        : null,
    };
  });
}

// Before an unobserved approach, the motor starts at rest. A moving
// receiver enters pivot grace at the boundary, not during the run-up.
export function openingLineup(frame, opening) {
  const seconds =
    opening === "stride3" ? 3 : opening === "stride45" ? 4.5 : null;
  if (!seconds) return prepareLineup(frame, opening);
  const short = [];
  const result = prepareLineup(frame, "stride", 1.5, short);
  if (!short.length) return result;
  const { players, preparation } = result.start;
  const longer = prepareLineup({ players: short }, "stride", seconds).start;
  preparation.playerTicks = {};
  for (const [index, player] of longer.players.entries()) {
    const i = players.findIndex((p) => p.id === player.id);
    players[i] = player;
    preparation.orders[i] = longer.preparation.orders[index];
    preparation.playerTicks[player.id] = longer.preparation.ticks;
  }
  return result;
}

// An unobserved run-in can begin at different instants. Only its duration
// varies. The motor creates the stride, support phase and fatigue.
export function cutApproach(player, ticks) {
  if (!Number.isInteger(ticks) || ticks < 180 || ticks > 360)
    throw Error("Run-in must be between 1.5 and 3 seconds");
  return prepareLineup({ players: [player] }, "stride", ticks * standing.dt).start;
}

function prepareLineup(frame, opening, seconds, short) {
  const moving = ["entry", "short", "stride"].includes(opening);
  const holder = moving ? undefined : frame.holder;
  const players = frame.players
    .map(({ id, team, x, y, stature }) =>
      ({ id, team, x, y, ...(stature !== undefined && { stature }) }))
    .sort((a, b) => a.id - b.id);
  const start = { holder, players };
  if (opening === "rest") return { start };
  if (!moving && !["projected", "approach"].includes(opening))
    throw Error("Unknown opening");
  seconds ??= ["entry", "stride"].includes(opening) ? 1.5 : 0.5;
  const lead = players.map((p) => {
    const { vx, vy } = frame.players.find((q) => q.id === p.id);
    if (![vx, vy].every(Number.isFinite))
      throw Error("Missing opening velocity");
    return p.id === holder
      ? p
      : { ...p, x: p.x - vx * seconds, y: p.y - vy * seconds };
  });
  const orders = approachOrders({ holder, players: lead }, start, seconds * 10);
  if (moving) for (const order of orders) {
    order.mode = "sprint";
    const { approachFace } = frame.players.find((p) => p.id === order.id);
    if (approachFace !== undefined) {
      if (!Array.isArray(approachFace) || approachFace.length !== 2 ||
          !approachFace.every(Number.isFinite) || !Math.hypot(...approachFace))
        throw Error("Invalid approach facing");
      [order.faceX, order.faceZ] = approachFace;
    }
  }
  const ticks = Math.round(seconds / standing.dt);
  if (Math.abs(seconds - ticks * standing.dt) > 1e-10)
    throw Error("Incompatible opening clock");
  const preparation = opening === "stride" ? { orders, ticks } : undefined;
  if (opening === "approach" || moving) {
    // Estimate the distance each motor covers accelerating into the play.
    // All placements are chosen before the scored team is created.
    const trial = lineup({ holder, players: lead, preparation }, true);
    // Retry only unresolved velocities, using the recorded precision of
    // 0.01 m/s. The extra run happens before the team shares a field.
    if (short)
      for (const body of trial.catchBodies()) {
        const row = frame.players.find((p) => p.id === body.id);
        if (Math.hypot(body.vel.x - row.vx, body.vel.z - row.vy) > 0.01)
          short.push(row);
      }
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

export function sliceOpening(frames, origin, opening, hz = 10) {
  const samples = approachLength(opening);
  if (!samples) return openingLineup(frames[origin], opening);
  const request = approachFrame(frames, origin, samples, hz);
  return openingLineup(request, positionStart(opening) ? "stride3" : "stride");
}

// A continuation measures unsteered motion. No disc, carrier or tag
// constraint enters the world, including with a stationary control.
export function continuation(frames, origin, end, opening, hz = 10) {
  if (
    !["rest", "stride", "stride3", "stride45"].includes(opening) &&
    !approachLength(opening)
  )
    throw Error("Invalid continuation");
  if (
    ![origin, end].every(Number.isInteger) ||
    origin < 0 ||
    end < origin ||
    end >= frames.length
  )
    throw Error("Invalid slice bounds");
  const { start } =
    opening === "rest"
      ? openingLineup({ players: frames[origin].players }, "rest")
      : sliceOpening(frames, origin, opening, hz);
  return { start, origin, end, events: [], keepRunning: true, hz };
}

export function reviewStart(states, frames, plan, opening) {
  const {
    origin,
    start: { preparation },
    hz = 10,
  } = plan;
  compareOpening(states, frames, origin, opening, hz);
  if (
    !positionStart(opening) &&
    !["stride3", "stride45"].includes(opening) &&
    !(plan.keepRunning && opening === "stride")
  )
    return;
  for (const p of states.slice(0, 14)) {
    p.startSeconds =
      (preparation.playerTicks?.[p.id] ?? preparation.ticks) * standing.dt;
    p.requestSource = positionStart(opening) ? "position" : "export";
    p.latestInputFrame = positionStart(opening)
      ? origin
      : Math.min(frames.length - 1, origin + 2);
    if (!positionStart(opening)) {
      p.requestVx = p.vx;
      p.requestVy = p.vy;
      p.requestMiss = p.velocityError;
    }
  }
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
  const initial = sliceOpening(frames, origin, opening);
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
  if (script === "coast" && releaseFrame !== undefined)
    throw Error("No release in a free run");
  const plan =
    script === "coast"
      ? continuation(frames, origin, end, opening)
      : scriptSlice(frames, origin, end, script, releaseFrame, opening);
  const states = [];
  const result = executeSlice(plan, {
    observe,
    releaseSupport,
    record: (team, i) => {
      if (i >= start) states.push(...sliceState(team, frames, i));
    },
  });
  if (origin === start) reviewStart(states, frames, plan, opening);
  return { ...result, states };
}
