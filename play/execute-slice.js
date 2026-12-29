import { coast, lineup, standing } from "./disc.js";
import { reviewContact } from "./run.js";

// The replay reads sparse mock decisions. Only due orders cross into the motor.
export function executeSlice(
  { start, runUp, origin, end, events, keepRunning },
  { observe, record } = {},
) {
  const ticks = 0.1 / standing.dt;
  if (!Number.isInteger(ticks)) throw Error("Incompatible motor clock");
  if (keepRunning && (events.length || start.holder || runUp))
    throw Error("A continuation requires free runners without a script");
  const team = lineup(start, true, observe);
  const attempts = [];
  let previous,
    contact,
    shifts = 0;
  function inspect(players, t) {
    const hits = team.takeHits();
    contact ??=
      reviewContact(players, t, previous) ??
      (hits.length ? { t, ids: [hits[0].a, hits[0].b] } : undefined);
    shifts += team.takePlants().filter((p) => p.shift > 0).length;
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
    released = false,
    orders;
  for (let i = origin; i <= end; i++) {
    const event = events[cursor]?.at === i ? events[cursor++] : undefined;
    if (event?.pivot) {
      if (holder !== event.pivot.holder) {
        holder = event.pivot.holder;
        established = undefined;
        released = false;
      }
      team.replayPivot(released ? undefined : holder);
    }
    if (event?.orders)
      orders = event.orders.map((o) =>
        o.id === holder && !released
          ? {
              id: holder,
              mode: "idle",
              faceX: event.stance?.faceX,
              faceZ: event.stance?.faceZ,
            }
          : o,
      );
    let fired;
    if (event?.release) {
      const { thrower, strict, exit } = event.release;
      const blocked = team.releaseBlock(thrower, established);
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
      const t = (i - origin) / 10 + step * standing.dt;
      team.present?.(t, players, step === 0 ? fired : undefined);
      inspect(players, t);
      if (i < end) {
        if (keepRunning && step % (ticks / 2) === 0)
          orders = team.catchBodies().map(coast);
        team.advance(orders, standing.dt);
      }
      if (holder && !released) established ??= team.pivot(holder);
    }
  }
  return { team, contact, shifts, attempts };
}
