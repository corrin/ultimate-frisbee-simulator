import { writeFileSync } from "node:fs";
import { csvFormat, greatest, group, least, max, min } from "d3";
import { Vector3 } from "three";
import { debugAnkleWorld } from "../upstream/disc/src/entities/anim/Feet.ts";
import { regions } from "./check-sky.js";
import { reviewedStrides } from "./reviewed-strides.js";
import { checks, recordedPass, surfacePlan } from "./sweep-records.js";

// The motor's most recent load-bearing foot and the animator's support
// track are different signals. Neither alone establishes contact on film.
export function watchSupport() {
  const shoes = new Map(), previous = new Map(), rows = [];
  function inspectStance(tick, roster, items) {
    for (const [i, { handle, rig }] of roster.entries()) {
      const { feet, kine, loco, body } = handle;
      const [id, geometry] = items[i];
      if (loco.id !== id) throw Error("Unexpected runner in the O12 stance comparison");
      const { position } = geometry.attributes;
      if (!shoes.has(id)) shoes.set(id, regions({
        position, skin: rig.skinnedMesh.geometry.attributes,
        joints: rig.skeleton.bones.map((b) => b.name),
      }));
      for (const side of ["L", "R"]) {
        const track = feet[side];
        const planted = !feet.free && track.contact;
        const key = id + side;
        const last = previous.get(key);
        const ankle = rig.bones["foot_" + side].getWorldPosition(new Vector3());
        const target = new Vector3();
        if (planted) debugAnkleWorld(track, kine, feet.normal, target);
        // Feet.updateFeet can assign a runner the opposite lead until
        // the first hard plant. Keep both the physical and visual sides.
        const assigned = (loco.foot.planted === "L") === (feet.parity === 1) ? "L" : "R";
        const loaded = loco.foot.contact && assigned === side;
        const repinned = last && last.lastPlant !== loco.foot.t;
        const low = min(shoes.get(id)["shoe" + side], (v) => position.getY(v));
        if (![low, ankle.y].every(Number.isFinite)) throw Error("Missing shoe in the O12 check");
        rows.push({
          id, tick, side, state: loco.state, airborne: loco.air.airborne,
          free: feet.free, weight: body.freeW, low, ankle: ankle.y, loaded, planted, parity: feet.parity, hard: loco.foot.hard,
          ankleError: planted ? ankle.distanceTo(target) : null,
          pinError: planted ? track.pos.distanceTo(track.plant) : null,
          stanceChange: planted && last?.planted && !repinned ? last.pin.distanceTo(track.plant) : null,
          plantChange: planted && last?.planted ? last.pin.distanceTo(track.plant) : null,
          difference: loaded && planted ? track.plant.distanceTo(loco.foot.pos) : null,
          step: last ? last.ankle.distanceTo(ankle) : null,
        });
        previous.set(key, { planted, ankle, pin: track.plant.clone(), lastPlant: loco.foot.t });
      }
    }
  }
  return { rows, inspectStance };
}

export async function checkTurf(method, hz) {
  const { record, summary } = recordedPass(method, hz);
  const { rows, inspectStance } = watchSupport();
  const run = await reviewedStrides(surfacePlan(method), { hz, inspectStance }, record);
  const cutoff = Math.floor(summary.through * hz + 1e-9);
  const live = rows.filter((r) => r.tick <= cutoff);
  if (live.length !== 28 * (cutoff + 1) || run.decisions.length)
    throw Error("Incomplete O12 support review");
  const roster = [];
  for (const [id, shoes] of group(live, (r) => r.id)) {
    const deep = least(shoes, (r) => r.low);
    const byTick = group(shoes, (r) => r.tick);
    const step = greatest(shoes, (r) => r.step);
    let below = 0, agree = 0, load = 0, air = 0;
    for (const [tick, feet] of byTick) {
      const measured = run.turf[tick].find((r) => r.id === id);
      const { low, ankle } = measured;
      for (const shoe of feet) {
        if (Math.abs((shoe.step ?? 0) - measured["step" + shoe.side]) > 1e-8)
          throw Error("Ankle motion disagrees with the replay at " + id + "/" + tick);
      }
      if (feet.length !== 2 || Math.abs(min(feet, (r) => r.low) - low) > 1e-8 ||
          Math.abs(min(feet, (r) => r.ankle) - ankle) > 1e-8)
        throw Error("A low point is outside the reviewed boots at " + id + "/" + tick);
      if (low < 0) below++;
      if (feet.some((r) => r.loaded)) load++;
      if (feet.some((r) => r.loaded && r.planted)) agree++;
      if (feet[0].airborne) air++;
    }
    roster.push({
      method, hz, id, ticks: byTick.size, below, air, load, agree,
      low: deep.low, tick: deep.tick, t: deep.tick / hz, side: deep.side,
      state: deep.state, weight: deep.weight, ankle: min(shoes, (r) => r.ankle),
      targetError: max(shoes, (r) => r.ankleError),
      pinError: max(shoes, (r) => r.pinError),
      plantChange: max(shoes, (r) => r.plantChange),
      stanceChange: max(shoes, (r) => r.stanceChange),
      originGap: max(shoes, (r) => r.difference),
      hardGap: max(shoes.filter((r) => r.hard), (r) => r.difference),
      step: step.step, stepTick: step.tick, stepSide: step.side,
    });
  }
  return { roster, live };
}

if (import.meta.main) {
  const roster = [], approach = [];
  for (const method of checks) for (const hz of [120, 240]) {
    const run = await checkTurf(method, hz);
    roster.push(...run.roster);
    const lowest = least(run.roster, (r) => r.low);
    console.log(method, hz, lowest.id, lowest.tick, lowest.low);
    approach.push(...run.live.filter((p) => p.id === 9 && p.tick / hz >= 1.1)
      .map((p) => ({ method, hz, ...p })));
  }
  writeFileSync("reports/turf.csv", csvFormat(roster) + "\n");
  writeFileSync("reports/turf-receiver.csv", csvFormat(approach) + "\n");
}
