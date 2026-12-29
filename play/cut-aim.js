import { createInterface } from "node:readline";
import { arrivalOrder } from "./disc.js";
import { Locomotion } from "../upstream/disc/src/sim/Locomotion.ts";

// A cutter can request the default jog or carry the incoming pace.
// The package owns the arrival taper. No other player or next aim is present.
export function cutAim() {
  const motor = new Locomotion();
  const jogger = motor.create({ id: 9, team: 0 });
  return ([x, z, targetX, targetZ, pace]) => {
    const order = arrivalOrder(jogger, { targetX, targetZ, mode: "jog" });
    if (pace != null) {
      if (!Number.isFinite(pace) || pace <= 0 || pace > order.desiredSpeed)
        throw Error("Expected a positive pace within the jog request");
      order.desiredSpeed = pace;
    }
    return motor.intentToDesired({ pos: { x, z } }, order);
  };
}

if (import.meta.main) {
  const aim = cutAim();
  for await (const row of createInterface({ input: process.stdin }))
    console.log(JSON.stringify(aim(JSON.parse(row))));
}
