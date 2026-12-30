import { readFileSync, writeFileSync } from "node:fs";
import { group, least, max, range, csvFormat } from "d3";
import { MathUtils, Vector3 } from "three";
import { DiscRuntime } from "../upstream/disc/src/sim/DiscRuntime.ts";
import { discNormal, throwDisc } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { asThrowKind } from "../upstream/disc/src/entities/Animator.ts";
import registered from "../examples/registered.json" with { type: "json" };
import { observations } from "./throw-order.js";
import { comparison } from "./check-whole.js";
import { launchPass } from "./handoff.js";
import { passExposures } from "./observed-flight.js";
import { throwMotion } from "./throw-motion.js";

const match = (plan) => (c) => c.clip === plan.clip && c.number === plan.number;

export { observations };

export function launch(request, grip, keepPlane, goal, hz, evidence) {
  const runtime = new DiscRuntime();
  const handoff = launchPass(runtime, { ...request, from: grip.pos }, grip, keepPlane);
  const { state } = runtime;
  const entry = {
    ...handoff,
    startGap: state.pos.distanceTo(goal.pos),
    faceGap: MathUtils.radToDeg(goal.normal.angleTo(discNormal(state))),
    exitGap: state.vel.distanceTo(goal.vel),
  };
  const misses = [];
  const { ground } = passExposures(state, evidence.map((e) => e.t), 1 / hz, (disc, ended) => {
    if (ended) return;
    const { depth, target } = evidence[misses.length];
    misses.push(depth ? disc.pos.distanceTo(target) : target.distanceToPoint(disc.pos));
  });
  return {
    ...entry, ground: ground ?? null, seen: misses.length, expected: evidence.length,
    first: misses[0] ?? null, worst: max(misses) ?? null,
  };
}

export function throwGoal(fit, hand = "R") {
  const { shot, spin, style: type } = fit;
  const [sx, sy, height, heading, power, angle, bank, nose] = shot;
  const aim = new Vector3(Math.cos(heading), 0, Math.sin(heading));
  const request = { type, aim, power, angle, bank, nose, spin, hand };
  const start = throwDisc(type, new Vector3(sx, height, sy), aim, power, angle, spin,
    { bank, nose, hand: "R" });
  const goal = { pos: start.pos, vel: start.vel, normal: discNormal(start) };
  return { goal, request, heading };
}

// Conditional control. Start a stationary pivot at the requested spot in
// isolation and compare with the airborne fit. This cannot certify a moving
// thrower, the approach to the spot, clearance of the mark or the catch.
export function windup(plan, fit, hz, headingDegrees, hand = "R") {
  const { clip, number: pass } = plan;
  const { check, track } = comparison(plan);
  const id = track.find((p) => p.t >= 0).holder;
  const [x, y, vx, vy] = plan.orders.find((p) => p.id === id).start;
  const { request, goal } = throwGoal(fit, hand);
  const { aim, type, power, spin } = request;
  const facing = Math.atan2(aim.x, aim.z) + MathUtils.degToRad(headingDegrees);
  const player = { id, team: 0, x, y, facing };
  const passOrder = { id, type, power, spin, at: 0.5, aim: [x + 10 * aim.x, y + 10 * aim.z] };
  const { mount, anchor } = throwMotion(player, passOrder, { side: hand === "R" ? -1 : 1, dt: 1 / hz });
  const evidence = observations(plan, check);
  const at = mount.history.at(-1);
  const blocked = mount.history.find((s) => s.blocked)?.blocked;
  const grip = { id, ...at };
  return [true, false].map((keepPlane) => ({
    clip, pass, hz, id, type, action: asThrowKind(type), hand, headingDegrees,
    pivotGap: Math.hypot(at.player.x - x, at.player.y - y),
    velocityGap: Math.hypot(vx - at.player.vx, vy - at.player.vy),
    peakTurn: max(mount.history, (s) => s.jump),
    anchorTurn: max(anchor.history, (s) => s.jump),
    blocked: blocked ?? null,
    ...(!blocked && launch(request, grip, keepPlane, goal, hz, evidence)),
  }));
}

if (import.meta.main) {
  const fits = JSON.parse(readFileSync("reports/whole-play-fits.json", "utf8"));
  const rows = [];
  for (const p of registered) {
    const attempts = fits.find(match(p)).attempts.filter((f) => f.status === "airborne");
    for (const [type, options] of group(attempts, (f) => f.style)) {
      const best = least(options, (f) => f.worst);
      for (const hz of [120, 240]) {
        for (const yaw of range(-180, 180, 22.5))
          rows.push(...windup(p, best, hz, yaw));
        console.log(p.clip, p.number, type, hz, rows.length);
      }
    }
  }
  writeFileSync("reports/registered-windup.csv", csvFormat(rows) + "\n");
}
