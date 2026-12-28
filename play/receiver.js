import { lineup, standing } from "./disc.js";
import { Vector2 } from "three";
export function receiverRun(start, order, settleId, lead, cue) {
  const runner = lineup(
    { players: [lead ?? start] },
    true,
    undefined,
    settleId,
  );
  if (lead) {
    const incoming = new Vector2(start.x - lead.x, start.y - lead.y);
    const speed = incoming.length() / 0.5;
    // Continue on the entry heading through the boundary without arrival braking.
    const aim = incoming.multiplyScalar(2).add(new Vector2(lead.x, lead.y));
    const approach = {
      id: start.id,
      mode: "run",
      desiredSpeed: speed,
      targetX: aim.x,
      targetZ: aim.y,
      arriveRadius: 0,
    };
    for (let tick = 0; tick < 60; tick++)
      runner.advance([approach], standing.dt);
  }
  const samples = [];
  for (let i = 0; i <= 216; i++) {
    if (i % 12 === 0) samples.push(runner.read()[0]);
    if (i < 216)
      runner.advance(
        [
          cue && i < cue.index * 12
            ? { ...order, targetX: cue.targetX, targetZ: cue.targetZ }
            : order,
        ],
        standing.dt,
      );
  }
  return {
    samples,
    shifts: runner.takePlants().filter((p) => p.shift > 0).length,
  };
}
