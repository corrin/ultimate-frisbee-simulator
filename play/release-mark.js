import { Animator } from "../upstream/disc/src/entities/Animator.ts";
import { DiscRuntime } from "../upstream/disc/src/sim/DiscRuntime.ts";
import { athleteSurface, intersectsPlate, possibleTouch } from "./disc-eyes.js";
import { laneRig } from "./lane-rig.js";
import { standing } from "./disc.js";
import { observeThrows, aimedPass } from "./possession-pass.js";
import { launchPass } from "./handoff.js";
import { scriptSlice } from "./motion.js";
import { executeSlice } from "./execute-slice.js";

// Isolate O6's pass around D5. Continue through the mark for a geometry
// check only. No reception or downstream flight is credited.
export function releaseMark(frames, script = "sprint", release = 14) {
  const plan = scriptSlice(frames, 0, 37, script, [release], "stride");
  const receiver = frames[37].players.find((p) => p.id === 10);
  const anim = new Animator({ detail: 0.65 });
  let rig, surface;
  plan.start.preparation.onStride = (p) => {
    if (p.id !== 5) return;
    rig = laneRig(p);
    anim.add(rig, p, { id: p.id });
    surface = athleteSurface(rig.skinnedMesh);
    return (dt) => anim.update(dt);
  };
  const trace = observeThrows();
  const shots = [];
  const rows = [];
  const { dt } = standing;
  const { attempts, contact, shifts } = executeSlice(
    { ...plan, end: release + 2 },
    {
      observe(t, bodies, players, fired) {
        trace.observe(t, bodies, players, fired);
        anim.update(t === 0 ? 0 : dt);
        const tick = Math.round((t - release / 10) / dt);
        if (tick < 0) return;
        rig.root.updateMatrixWorld(true);
        const tree = surface(tick);
        const d5 = players.find((p) => p.id === 5);
        const handler = players.find((p) => p.id === 6);
        if (fired === 6) {
          const grip = {
            id: 6,
            pos: trace.grips.get(release),
            normal: trace.normals.get(release),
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
          if (tick > 0) for (let k = 0; k < steps; k++) disc.step(dt / steps);
          const pos = disc.state.pos;
          const gap = Math.hypot(pos.x - d5.x, pos.z - d5.y);
          const reach = standing.firstReach(
            [d5],
            {
              x: pos.x,
              y: pos.z,
              height: pos.y,
              ground: disc.state.touchedGround,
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
  if (
    attempts.length !== 1 ||
    attempts[0].blocked ||
    !shots.length ||
    contact ||
    shifts
  )
    throw Error("Check O6's pivot and approach");
  return rows;
}
