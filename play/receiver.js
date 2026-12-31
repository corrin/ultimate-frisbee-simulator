import { lineup, standing } from "./disc.js";
import { Vector2 } from "three";
import { reviewContact } from "./run.js";
export function receiverRun(start, order, settleId, lead, cue) {
  const runner = lineup(
    { players: [lead ?? start] },
    true,
    undefined,
    settleId,
  );
  const result = runApproach(
    runner,
    [{ order, cue }],
    lead ? [incomingOrder(start, lead)] : null,
  );
  return { ...result, samples: result.frames.map((f) => f[0]) };
}

export function runApproach(runner, routes, incoming, leadFrames = 5, onFrame) {
  const dt = runner.dt ?? standing.dt;
  const ticks = 0.1 / dt;
  if (!Number.isInteger(ticks) || ticks < 1)
    throw Error("Motor clock must divide a recording interval");
  const frames = [];
  const approach = [];
  let contact, previous;
  const shifted = [];
  const cutExits = [];
  for (let i = incoming ? -ticks * leadFrames : 0; i <= 18 * ticks; i++) {
    const players = runner.read();
    const hits = runner.takeHits();
    const t = i * dt;
    for (const p of runner.takePlants())
      if (p.shift > 0) shifted.push({ ...p, t });
    for (const e of runner.takeCutExits?.() ?? []) cutExits.push({ ...e, t });
    contact ??=
      reviewContact(players, t, previous) ??
      (hits.length ? { ids: [hits[0].a, hits[0].b], t } : undefined);
    previous = players;
    if (i < 0) {
      if (i % ticks === 0) approach.push(players);
      runner.advance(incoming, dt);
      continue;
    }
    if (i % ticks === 0) {
      frames.push(players);
      onFrame?.(players, t);
    }
    if (i < 18 * ticks)
      runner.advance(
        routes.map(({ order, cue }) =>
          cue && i < cue.index * ticks
            ? {
                ...order,
                targetX: cue.targetX,
                targetZ: cue.targetZ,
                ...(cue.pace == null
                  ? {}
                  : { desiredSpeed: cue.pace, arriveRadius: 0 }),
              }
            : order,
        ),
        dt,
      );
  }
  return {
    approach,
    frames,
    contact,
    shifted,
    cutExits,
    shifts: shifted.length,
  };
}

export function incomingOrder(start, lead, leadFrames = 5) {
  const incoming = new Vector2(start.x - lead.x, start.y - lead.y);
  const speed = incoming.length() / (leadFrames / 10);
  // Continue on the entry heading through the boundary without arrival braking.
  const aim = incoming.multiplyScalar(2).add(new Vector2(lead.x, lead.y));
  return {
    id: start.id,
    mode: "run",
    desiredSpeed: speed,
    targetX: aim.x,
    targetZ: aim.y,
    arriveRadius: 0,
  };
}
