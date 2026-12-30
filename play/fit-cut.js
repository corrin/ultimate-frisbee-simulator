import { createInterface } from "node:readline";
import { Vector3 } from "three";
import { bodyHeading } from "./field-view.js";
import { lineup } from "./disc.js";
import { cutOrder, defensiveForce, requestTime } from "./cut-orders.js";
import { cutApproach, openingLineup } from "./motion.js";
import { Animator } from "../upstream/disc/src/entities/Animator.ts";
import { laneRig } from "./lane-rig.js";
import { leavingStance } from "./pivot-step.js";
import { GAIT_MIN_SPEED } from "../upstream/disc/src/sim/move/Gait.ts";

// Single-runner trials isolate attainable cuts. Only the shared 7-on-7
// execution can test contact, space around the disc or the team result.
function tryCut({ id, team, start, cuts, hz, verify, dense, moving, rate = 120, hold,
  runInTicks, approachFace, faces, shirtTicks, force = 0, jumpAt }) {
  const [x, y, vx, vy] = start;
  const player = { id, team, x, y, vx, vy, approachFace };
  const opening = runInTicks === undefined ? openingLineup({ players: [player] }, "stride3").start :
    cutApproach(player, runInTicks);
  if (faces && faces.length !== cuts.length) throw Error("Missing facing orders");
  if (jumpAt !== undefined && (hold || !requestTime(jumpAt, cuts.length / hz)))
    throw Error("Invalid jump on a cut");
  if (hold) {
    if (team !== 0 || !Number.isInteger(hold) || hold < 1 || hold > cuts.length)
      throw Error("Bad pivot interval");
    opening.holder = id;
  }
  let stance, interrupted, shoulders;
  const shirt = [];
  if (shirtTicks && (!verify || shirtTicks.some((tick) =>
    !Number.isInteger(tick) || tick < 0 || tick > rate * cuts.length / hz)))
    throw Error("Shirt exposure outside the verified cut");
  let elapsed = 0;
  if (verify) {
    opening.preparation.onStride = (loco) => {
      const animator = new Animator({ detail: 0.65 });
      const rig = laneRig(loco);
      const actor = animator.add(rig, loco, { id: loco.id });
      actor.marking = defensiveForce(team, force);
      const joint = (side) => rig.bones["upperArm_" + side].getWorldPosition(new Vector3()).toArray();
      shoulders = () => bodyHeading(joint("L"), joint("R"));
      stance = (dt) => {
        const check = leavingStance(actor);
        animator.update(dt);
        const issue = check?.();
        if (issue) interrupted ??= { t: elapsed, side: issue.side, gap: issue.gap };
      };
      return stance;
    };
  }
  const runner = lineup(opening, true);
  if (![120, 240].includes(rate)) throw Error("Unknown motor clock");
  const dt = 1 / rate, ticks = rate / hz;
  if (!Number.isInteger(ticks)) throw Error("Off-clock cut");
  const path = [];
  const stalls = [];
  const leaps = [];
  const sample = () => {
    const [p] = runner.catchBodies();
    if (shirtTicks?.includes(path.length)) shirt.push(shoulders());
    path.push([p.pos.x, p.pos.z]);
    if (verify && jumpAt !== undefined)
      leaps.push([p.air.airborne, p.pos.y - p.groundY - p.hipHeight, p.vel.x, p.vel.z]);
  };
  sample();
  let plant;
  for (const [index, cut] of cuts.entries()) {
    let slow = 0;
    for (let tick = 0; tick < ticks; tick++) {
      const [p] = runner.catchBodies();
      if (moving)
        slow = Math.max(slow, moving * GAIT_MIN_SPEED - Math.hypot(p.vel.x, p.vel.z));
      const order = cutOrder(p, cut, faces?.[index]);
      if (jumpAt !== undefined && index * ticks + tick === Math.round(jumpAt * rate))
        order.action = { kind: "jump" };
      runner.advance([order], dt);
      if (hold && index < hold) plant ??= runner.pivot(id);
      if (verify) {
        elapsed += dt;
        for (const issue of runner.takeCutExits())
          interrupted ??= { t: elapsed, ...issue };
        for (const plant of runner.takePlants())
          if (plant.shift > 0) interrupted ??= { t: elapsed, ...plant };
        stance(dt);
      }
      if (verify || dense) sample();
    }
    if (index + 1 === hold) {
      const blocked = runner.releaseBlock(id, plant);
      if (verify && blocked) interrupted ??= { t: elapsed, blocked };
      runner.release(id);
    }
    if (moving) stalls.push(slow);
    if (!verify && !dense) sample();
  }
  if (moving) return { path, stalls };
  return verify ? { path, interrupted, ...(leaps.length && { leaps }), ...(shirtTicks && { shirt }) } : path;
}

for await (const line of createInterface({ input: process.stdin }))
  console.log(JSON.stringify(tryCut(JSON.parse(line))));
