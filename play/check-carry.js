import { readFileSync, writeFileSync } from "node:fs";
import { Vector3 } from "three";
import { csvFormat } from "d3";
import { cutOrder } from "./cut-orders.js";
import { lineup } from "./disc.js";
import { watchCarry } from "./grip.js";
import { openingLineup } from "./motion.js";
import { prepareRunner } from "./read-pass.js";
import { pivotFits } from "./check-pivot-throws.js";
import step from "../examples/unsupported-step.json" with { type: "json" };
import { referencePivot } from "./rehearse.js";
import { throwCues } from "./throw-motion.js";
import { throwGoal } from "./check-windup.js";
import { handExit } from "./check-hand-exit.js";
import pairs from "../reports/reception-paired.json" with { type: "json" };

const facing = pairs.find((p) => p.model === "disc120" && p.source === "lines" &&
  p.segment === "paired" && p.rim === 142 && p.through === 435);

export function carryRequest(plan, hz, call) {
  const { holder, video, release } = plan;
  if (!facing || facing.launch !== release || facing.clip !== plan.clip ||
      facing.number !== plan.number || holder !== 12 || ![120, 240].includes(hz))
    throw Error("Missing O12 throw or motor clock");
  const { request, goal, heading } = throwGoal(facing.attempts[facing.choice]);
  const throughTick = Math.round((release - video) * (1001 / 30000) * hz);
  const throwAt = throwCues({ ...request, heading }, 1 / hz, throughTick);
  const orders = plan.orders.map((o) => {
    if (o.id !== holder) return o;
    if (call === "refit") return plan.carry;
    if (["hold", "swing", "aim"].includes(call)) return o;
    if (!/^brake[0-5]$/.test(call)) throw Error("Unknown braking instruction");
    const start = Number(call.at(-1)) * o.hz / 10;
    return { ...o, cuts: o.cuts.map((c, i) => i < start ? c : [0, 0]) };
  });
  // The isolated swing holds the cutter's facing instructions constant.
  const cue = call === "hold" ? () => ({}) : call === "swing" ?
    (tick) => ({ ...throwAt(tick), face: undefined }) : throwAt;
  return { orders, goal, cue, throughTick };
}

export async function carryTrial(plan, hz, call, extra = {}) {
  const { orders, goal, cue, throughTick } = carryRequest(plan, hz, call);
  const options = { hz, isolate: true, inspectBody: true, throughTick, ...extra };
  const run = await referencePivot(orders, plan.holder, cue, options);
  if (run.decisions.length) throw Error("A scripted handler received sensory input");
  return { run, goal, throughTick };
}

export function readCarry({ run, goal, throughTick }, id, call) {
  const { history, contact, shift, touch, ground } = run;
  const blocker = contact ?? shift ?? touch ?? (ground != null ? { t: ground, kind: "Ground" } : null);
  if (!history.length || (!blocker && history.length !== throughTick + 1))
    throw Error("Incomplete approach to O12's release");
  const rows = history.map((f) => {
    const p = f.players.find((p) => p.id === id);
    const pose = f.landmarks.get(id);
    const hips = new Vector3(...pose.thigh_L).lerp(new Vector3(...pose.thigh_R), 0.5);
    if (f.held !== id || pose.hand !== "R" || !f.support)
      throw Error("Inconsistent grip or support");
    return {
      gripReview: f.gripFault?.kind, t: f.t, xy: [p.x, p.y], v: [p.vx, p.vy], hip: hips.toArray(),
      disc: f.disc, left: pose.foot_L, right: pose.foot_R, support: f.support,
      lock: f.pivot && [f.pivot.x, f.pivot.z], blocked: f.blocked, carryFault: f.carryFault,
    };
  });
  const last = history.at(-1);
  const gap = new Vector3(...last.disc).distanceTo(goal.pos);
  const rig = last.support.pivot;
  const delivered = !blocker && !last.blocked && call !== "hold" && rig &&
    (rig === "L" ? last.support.left : last.support.right);
  const exit = delivered ? handExit(history.at(-2), last) : null;
  const v = exit && new Vector3(...exit.velocity);
  const prior = history.at(-2);
  const mount = !blocker && prior ? new Vector3(...last.disc)
    .sub(new Vector3(...prior.disc)).divideScalar(last.t - prior.t) : null;
  return { rows, blocker, gap: blocker ? null : gap, mount: mount?.length(),
    mountError: mount?.distanceTo(goal.vel),
    speed: v && v.length(), velocityError: v && v.distanceTo(goal.vel),
    spin: exit && exit.omega[2] };
}

// Isolate the hand switch before the swing. Finer samples of the same
// braking and return instructions test whether the step tends to zero.
export function carryStep(order, face, hz) {
  const { id, team, start: [x, y, vx, vy], hz: rate, cuts } = order;
  const { start } = openingLineup({ players: [{ id, team, x, y, vx, vy }] }, "stride3");
  start.holder = id;
  let athlete;
  start.preparation.onStride = (p) => {
    athlete = prepareRunner(p, "follow");
    athlete.handle.carrying = true;
    return athlete.pose;
  };
  const lane = lineup(start, true);
  const plate = athlete.seat(), watch = watchCarry(athlete.handle);
  const p = athlete.handle.loco;
  const { pelvis, hand_R } = athlete.rig.bones;
  const position = (bone) => bone.getWorldPosition(new Vector3());
  const sites = () => ({
    runner: p.pos.clone(), pelvis: position(pelvis), hand: position(hand_R), disc: position(plate),
  });
  let before = sites();
  watch.observe(0, before.disc);
  for (let tick = 1; tick <= cuts.length * hz / rate; tick++) {
    const cut = cuts[Math.floor((tick - 1) * rate / hz)];
    lane.advance([cutOrder(p, cut, face)], 1 / hz);
    const blocked = watch.blocked();
    athlete.pose(1 / hz);
    const next = sites();
    const fault = watch.observe(tick / hz, next.disc);
    if (fault) {
      if (blocked !== watch.blocked()) throw Error("Release bypassed the carry review");
      return { id, hz, tick, t: fault.t, run: fault.run, blocked,
        ...Object.fromEntries(Object.entries(next).map(([k, pt]) => [k, pt.distanceTo(before[k])])) };
    }
    before = next;
  }
  throw Error("Missing change of carry");
}

export function carrySteps(plan) {
  const { orders, cue } = carryRequest(plan, 120, "brake1");
  const brake = orders.find((o) => o.id === plan.holder);
  const { heading } = throwGoal(pivotFits(step)[0]);
  return [120, 240, 480, 960, 1920, 3840].flatMap((hz) => [
    carryStep(brake, cue(0).face, hz),
    carryStep(step.order, [Math.cos(heading), Math.sin(heading)], hz),
  ]);
}

if (import.meta.main) {
  const plays = JSON.parse(readFileSync("reports/carry-orders.json"));
  writeFileSync("reports/carry-step.csv", csvFormat(carrySteps(plays.at(-1))) + "\n");
  const cases = [];
  for (const p of plays) {
    for (const hz of [120, 240]) {
      for (const call of ["hold", "swing", "aim", "refit", "brake0", "brake1", "brake2",
        "brake3", "brake4", "brake5"]) {
        const key = { video: p.video, hz, call };
        try {
          const body = await carryTrial(p, hz, call);
          cases.push({ ...key, ...readCarry(body, p.holder, call) });
        } catch (err) {
          if (!err.stanceFault) throw err;
          cases.push({ ...key, interrupted: err.stanceFault });
        }
      }
    }
    console.log(p.video, cases.length);
  }
  writeFileSync("artifacts/carry-runs.json", JSON.stringify(cases));
}
