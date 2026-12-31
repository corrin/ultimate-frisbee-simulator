import { writeFileSync } from "node:fs";
import { csvFormat } from "d3";
import { Box3, Quaternion, Vector3 } from "three";
import { DISC } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { plateGeometry } from "./disc-volume.js";
import { referenceReceiver } from "./rehearse.js";
import { surfacePlan } from "./sweep-records.js";

// O12's trial begins at exposure 397. Exposure 438 is the last disc
// sighting before the contested reception. Include its bracketing ticks.
export const lastSight = (438 - 397) * 1001 / 30000;

export async function highArc(hz) {
  if (![120, 240].includes(hz)) throw Error("Unknown O12 clock");
  const throughTick = Math.ceil(lastSight * hz);
  const run = await referenceReceiver(surfacePlan("sky"), { hz, throughTick });
  if (run.history.length !== throughTick + 1 || run.decisions.length ||
      run.shift || run.contact || run.touch || run.ground !== undefined)
    throw Error("O12's free flight is interrupted before the final sighting");
  const up = new Vector3(0, 1, 0);
  const shape = plateGeometry.clone();
  return run.history.map(({ t, disc, normal }, tick) => {
    const [x, height, y] = disc;
    const [nx, nh, ny] = normal;
    const pose = new Quaternion().setFromUnitVectors(up, new Vector3(...normal));
    shape.copy(plateGeometry).applyQuaternion(pose);
    const bounds = new Box3().setFromBufferAttribute(shape.attributes.position);
    return { hz, tick, t, x, y, height, nx, ny, nh, radius: DISC.radius,
      half: DISC.halfHeight, bottom: height + bounds.min.y };
  });
}

if (import.meta.main) {
  const arcs = await Promise.all([120, 240].map(highArc));
  writeFileSync("reports/sky-flight.csv", csvFormat(arcs.flat()) + "\n");
}
