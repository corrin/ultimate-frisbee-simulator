import { readFileSync } from "node:fs";
import { autoType, csvParse } from "d3";
import { Vector3 } from "three";
import { DiscRuntime } from "../upstream/disc/src/sim/DiscRuntime.ts";
import { FIXED_DT } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { makeAttributes } from "../upstream/disc/src/sim/AI.ts";
import { Rng } from "../upstream/disc/src/sim/Rng.ts";

// Clip 5. Track 14 aligns with camera frame 264. The last fit sample
// (294) is 1.001 s later. At track 25 the entire fit is in the past.
export function inFlightStarts(
  rows = csvParse(readFileSync("reports/camera-flight.csv", "utf8"), autoType),
) {
  const openings = {};
  const handler = makeAttributes(new Rng(0x10c05eed), "handler");
  const spin = 0.45 + (0.55 * handler.throwPower) / 100;
  for (const type of ["forehand", "backhand"]) {
    const fits = rows.filter(
      (r) =>
        r.lens === "fixed" &&
        r.release === 264 &&
        r.scope === "early" &&
        r.pose === "swing" &&
        r.type === type,
    );
    if (fits.length !== 1 || String(fits[0].converged).toLowerCase() !== "true")
      throw Error("Missing early arc fit");
    const { gripX, gripY, gripHeight, heading, power, angle, bank } = fits[0];
    if (
      ![gripX, gripY, gripHeight, heading, power, angle, bank].every(
        Number.isFinite,
      ) ||
      fits[0].spin !== spin
    )
      throw Error("Invalid flight fit");
    const disc = new DiscRuntime();
    disc.release({
      type,
      hand: "R",
      from: new Vector3(gripX, gripHeight, gripY),
      aim: new Vector3(Math.cos(heading), 0, Math.sin(heading)),
      power,
      angle,
      bank,
      spin,
    });
    for (let tick = 0; tick < 132; tick++) disc.step(FIXED_DT);
    const { pos, vel, orient, omega, touchedGround } = disc.state;
    if (touchedGround) throw Error("Disc landed before the slice");
    openings[type] = {
      position: pos.toArray(),
      velocity: vel.toArray(),
      orient: orient.toArray(),
      omega: omega.toArray(),
    };
  }
  return openings;
}
