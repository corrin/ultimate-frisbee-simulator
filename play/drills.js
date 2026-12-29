import { Locomotion } from "../upstream/disc/src/sim/Locomotion.ts";
import { FIXED_DT } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { Vector2, MathUtils } from "three";

export function athlete() {
  const motor = new Locomotion();
  const p = motor.create({ id: 1, facing: Math.PI / 2 });
  return {
    step: (order) => motor.step(p, p.air.airborne ? {} : order, FIXED_DT),
    read: () => ({
      x: p.pos.x,
      y: p.pos.z,
      speed: p.vel.length(),
      stamina: p.stamina,
      state: p.state,
    }),
  };
}

export function direction(angle, mode = "run", speed) {
  const v = new Vector2(1, 0).rotateAround(
    new Vector2(),
    MathUtils.degToRad(angle),
  );
  return { mode, dir: { x: v.x, z: v.y }, speed };
}

export const hz = Math.round(1 / FIXED_DT);

export function freshCut(
  { pace, angle, cue = 0, hold = false },
  create = athlete,
) {
  const runner = create();
  const approach = direction(0, "run", pace);
  const path = [];
  let order = approach;
  for (let tick = -3 * hz; tick <= 1.5 * hz; tick++) {
    if (tick === Math.round(cue * hz))
      order = direction(angle, "run", hold ? pace : undefined);
    if (tick >= -1.5 * hz && tick % (hz / 10) === 0) {
      const { x, y } = runner.read();
      path.push([x, y]);
    }
    runner.step(order);
  }
  return path;
}
