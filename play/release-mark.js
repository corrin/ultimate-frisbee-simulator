import { Animator } from "../upstream/disc/src/entities/Animator.ts";
import { touchesGrass } from "./disc-volume.js";
import { DiscRuntime } from "../upstream/disc/src/sim/DiscRuntime.ts";
import { athleteSurface, intersectsPlate, possibleTouch } from "./disc-eyes.js";
import { laneRig } from "./lane-rig.js";
import { standing } from "./disc.js";
import { leavingStance } from "./pivot-step.js";
import { aimedPass } from "./possession-pass.js";
import { observePivot } from "./handler-pivot.js";
import { launchPass } from "./handoff.js";
import { scriptSlice } from "./motion.js";
import { greatest, max } from "d3";
import { executeSlice } from "./execute-slice.js";
import { approachLength, approachFrame } from "./approach-vector.js";

// Isolate O6's pass around D5. Continue through the mark for a geometry
// check only. No reception or downstream flight is credited.
export function releaseMark(
  frames,
  script = "sprint",
  release = 14,
  origin = 0,
  warm = false,
  pair = false,
  opening = "stride",
) {
  const plan = scriptSlice(frames, origin, 37, script, [release], opening);
  if (!plan.start.preparation) throw Error("A mark check requires a prepared stride");
  if (pair) {
    const atMark = ({ id }) => id === 5 || id === 6;
    plan.start.players = plan.start.players.filter(atMark);
    plan.start.preparation.orders =
      plan.start.preparation.orders.filter(atMark);
    for (const e of plan.events)
      if (e.orders) e.orders = e.orders.filter(atMark);
  }
  const elapsed = release - origin;
  const receiver = frames[37].players.find((p) => p.id === 10);
  const anim = new Animator({ detail: 0.65 });
  const trace = observePivot(undefined, elapsed, false);
  let rig, surface, mark, interrupted;
  plan.start.preparation.onStride = (p) => {
    if (warm && p.id === 6) return trace.prepareHandler(p);
    if (p.id !== 5) return;
    rig = laneRig(p);
    mark = anim.add(rig, p, { id: p.id });
    surface = athleteSurface(rig.skinnedMesh);
    return (dt) => anim.update(dt);
  };
  const shots = [];
  const rows = [];
  const start = { origin, script, release, warm, pair };
  const samples = approachLength(opening);
  const request = samples
    ? approachFrame(frames, origin, samples)
    : frames[origin];
  const { dt } = standing;
  const { attempts, contact, shifts } = executeSlice(
    { ...plan, end: release + 2 },
    {
      releaseSupport: trace.releaseSupport,
      record(team, frame) {
        if (frame !== origin && frame !== release) return;
        const players = team.catchBodies().map(({ id, pos, vel }) => {
          const p = frames[frame].players.find((p) => p.id === id);
          return {
            id,
            positionError: Math.hypot(p.x - pos.x, p.y - pos.z),
            velocityError: Math.hypot(p.vx - vel.x, p.vy - vel.z),
            vx: p.vx,
            vy: p.vy,
            simVx: vel.x,
            simVy: vel.z,
          };
        });
        if (frame === origin) {
          const worst = greatest(players, (p) => p.velocityError);
          start.worstVelocity = worst.velocityError;
          start.worstPosition = max(players, (p) => p.positionError);
          start.worstId = worst.id;
          start.sourceVx = worst.vx;
          start.sourceVy = worst.vy;
          start.motorVx = worst.simVx;
          start.motorVy = worst.simVy;
          if (opening !== "stride") {
            start.opening = opening;
            start.worstRequest = max(players, (p) => {
              const q = request.players.find((q) => q.id === p.id);
              return Math.hypot(p.simVx - q.vx, p.simVy - q.vy);
            });
          }
        }
        for (const [id, name] of [
          [5, "mark"],
          [6, "handler"],
        ]) {
          const runner = players.find((p) => p.id === id);
          if (frame === origin)
            start[name + "StartSpeedError"] = runner.velocityError;
          else {
            start[name + "PositionError"] = runner.positionError;
            start[name + "VelocityError"] = runner.velocityError;
          }
        }
      },
      observe(t, bodies, players, fired) {
        trace.observe(t, bodies, players, fired);
        const step = leavingStance(mark);
        anim.update(t === 0 ? 0 : dt);
        const fault = step?.();
        if (fault) interrupted ??= { ...fault, t: origin / 10 + t };
        const tick = Math.round((t - elapsed / 10) / dt);
        if (tick < 0) return;
        rig.root.updateMatrixWorld(true);
        const tree = surface(tick);
        const d5 = players.find((p) => p.id === 5);
        const handler = players.find((p) => p.id === 6);
        if (fired === 6) {
          const grip = {
            id: 6,
            pos: trace.grips.get(elapsed),
            normal: trace.normals.get(elapsed),
          };
          for (const type of ["forehand", "backhand"])
            for (const plane of ["held", "command"]) {
              const request = aimedPass(grip.pos.clone(), receiver, type);
              for (const steps of [1, 2]) {
                const disc = new DiscRuntime();
                launchPass(disc, request, grip, plane === "held");
                shots.push({
                  disc,
                  type,
                  plane,
                  steps,
                  from: disc.state.pos.clone(),
                });
              }
            }
        }
        for (const { disc, type, plane, steps, from } of shots) {
          if (tick > 0)
            for (let k = 0; k < steps && !touchesGrass(disc.state); k++)
              disc.step(dt / steps);
          const pos = disc.state.pos;
          const gap = Math.hypot(pos.x - d5.x, pos.z - d5.y);
          const reach = standing.firstReach(
            [d5],
            {
              x: pos.x,
              y: pos.z,
              height: pos.y,
              ground: touchesGrass(disc.state),
            },
            handler,
            tick * dt,
          );
          rows.push({
            script,
            release,
            type,
            plane,
            hz: steps / dt,
            tick,
            t: release / 10 + tick * dt,
            x: pos.x,
            y: pos.z,
            height: pos.y,
            markerX: d5.x,
            markerY: d5.y,
            gap,
            reach: reach?.kind,
            swept: possibleTouch(tree, from, pos),
            mesh: intersectsPlate(tree, disc.state),
          });
          from.copy(pos);
        }
      },
    },
  );
  if (attempts.length !== 1 || (!attempts[0].blocked && !shots.length))
    throw Error("Missing O6 release trial");
  const change = trace.transitions.find((p) => p.id === 6 && p.t <= elapsed / 10);
  return {
    start: {
      ...start,
      blocked: attempts[0].blocked,
      carryAt: change && origin / 10 + change.t,
      carryGap: change?.gap,
      contact: contact?.t,
      players: contact?.ids.join("/"),
      shifts,
      interruptedAt: interrupted?.t,
      foot: interrupted?.side,
      footGap: interrupted?.gap,
    },
    rows,
  };
}
