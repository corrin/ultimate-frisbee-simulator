import { coast, lineup, standing } from "./disc.js";
import { reviewContact } from "./run.js";
import { observeThrows } from "./possession-pass.js";

function pivotOrder(id, stance) {
  const { faceX, faceZ, targetX, targetZ, desiredSpeed } = stance ?? {};
  const stepping = targetX !== undefined || targetZ !== undefined;
  if (
    ((faceX !== undefined || faceZ !== undefined) &&
      ![faceX, faceZ].every(Number.isFinite)) ||
    (stepping && ![targetX, targetZ].every(Number.isFinite)) ||
    (desiredSpeed !== undefined &&
      (!stepping || !Number.isFinite(desiredSpeed) || desiredSpeed < 0))
  )
    throw Error("Invalid pivot request");
  return stepping
    ? { id, mode: "pivot", faceX, faceZ, targetX, targetZ, desiredSpeed }
    : { id, mode: "idle", faceX, faceZ };
}

// The replay reads sparse mock decisions. Only due orders cross into the motor.
export function executeSlice(
  { start, runUp, origin, end, events, keepRunning, hz = 10 },
  { observe, record, releaseSupport } = {},
) {
  const ticks = 1 / hz / standing.dt;
  const refresh = 0.05 / standing.dt;
  if (
    (hz !== 10 && !(hz === 15 && keepRunning)) ||
    ![ticks, refresh].every(Number.isInteger)
  )
    throw Error("Incompatible motor clock");
  if (keepRunning && (events.length || start.holder || runUp))
    throw Error("A continuation requires free runners without a script");
  // A release trial needs a foot history even when no camera is recording it.
  const support =
    !releaseSupport && events.some((e) => e.release)
      ? observeThrows()
      : undefined;
  const present =
    support && observe
      ? (...args) => {
          support.observe(...args);
          observe(...args);
        }
      : (support?.observe ?? observe);
  releaseSupport ??= support?.releaseSupport;
  const team = lineup(start, true, present);
  const attempts = [];
  const cutExits = [];
  let previous,
    contact,
    shifts = 0;
  function inspect(players, t) {
    const hits = team.takeHits();
    contact ??=
      reviewContact(players, t, previous) ??
      (hits.length ? { t, ids: [hits[0].a, hits[0].b] } : undefined);
    shifts += team.takePlants().filter((p) => p.shift > 0).length;
    for (const change of team.takeCutExits()) cutExits.push({ ...change, t });
    previous = players;
  }
  if (runUp) {
    for (let i = -runUp.ticks; i < 0; i++) {
      inspect(team.read(), i * standing.dt);
      team.advance(runUp.orders, standing.dt);
    }
  }
  let cursor = 0,
    holder = start.holder,
    established,
    stance,
    released = false,
    orders;
  for (let i = origin; i <= end; i++) {
    const event = events[cursor]?.at === i ? events[cursor++] : undefined;
    if (event?.pivot) {
      if (holder !== event.pivot.holder) {
        holder = event.pivot.holder;
        established = undefined;
        stance = undefined;
        released = false;
      }
      team.replayPivot(released ? undefined : holder);
    }
    if (event?.stance) {
      if (!holder || released) throw Error("No holder for a pivot request");
      stance = event.stance;
    }
    if (event?.orders || (event?.stance && i < end))
      orders = (event.orders ?? orders).map((o) =>
        o.id === holder && !released ? pivotOrder(holder, stance) : o,
      );
    let fired;
    if (event?.release) {
      const { thrower, strict, exit } = event.release;
      const blocked =
        team.releaseBlock(thrower, established) ?? releaseSupport?.(thrower);
      attempts.push({ frame: i, thrower, blocked });
      if (blocked && strict) throw Error(blocked);
      if (!blocked) {
        fired = thrower;
        team.release(thrower);
        released = true;
        if (exit) orders = orders.map((o) => (o.id === thrower ? exit : o));
      }
    }
    record?.(team, i);
    for (let step = 0; step < (i === end ? 1 : ticks); step++) {
      const players = team.read();
      const t = (i - origin) / hz + step * standing.dt;
      team.present?.(t, players, step === 0 ? fired : undefined);
      inspect(players, t);
      if (i < end) {
        if (keepRunning && ((i - origin) * ticks + step) % refresh === 0)
          orders = team.catchBodies().map(coast);
        team.advance(orders, standing.dt);
      }
      if (holder && !released) established ??= team.pivot(holder);
    }
  }
  return { team, contact, shifts, cutExits, attempts };
}
