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

export function runApproach(runner, routes, incoming, leadFrames = 5) {
  const frames = [];
  let contact;
  const shifted = [];
  for (let i = incoming ? -12 * leadFrames : 0; i <= 216; i++) {
    const players = runner.read();
    const hits = runner.takeHits();
    const t = i * standing.dt;
    for (const p of runner.takePlants())
      if (p.shift > 0) shifted.push({ ...p, t });
    contact ??=
      reviewContact(players, t) ??
      (hits.length ? { ids: [hits[0].a, hits[0].b], t } : undefined);
    if (i < 0) {
      runner.advance(incoming, standing.dt);
      continue;
    }
    if (i % 12 === 0) frames.push(players);
    if (i < 216)
      runner.advance(
        routes.map(({ order, cue }) =>
          cue && i < cue.index * 12
            ? { ...order, targetX: cue.targetX, targetZ: cue.targetZ }
            : order,
        ),
        standing.dt,
      );
  }
  return {
    frames,
    contact,
    shifted,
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
