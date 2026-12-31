import { writeFileSync } from "node:fs";
import { touchesGrass } from "./disc-volume.js";
import { csvFormat, mean } from "d3";
import { Vector3 } from "three";
import { DiscRuntime } from "../upstream/disc/src/sim/DiscRuntime.ts";
import { scriptSlice, sliceState } from "./motion.js";
import { passage } from "./recording.js";
import { executeSlice } from "./execute-slice.js";
import { standing } from "./disc.js";
import { aimedPass } from "./possession-pass.js";
import { launchPass } from "./handoff.js";
import { observePivot, pivotReview, requestPivot } from "./handler-pivot.js";
import opening from "../examples/o6-pivot.json" with { type: "json" };
import { passWindow } from "./motion-replay.js";

const { holder, mark, target, source } = opening;
const frames = passage({ source, start: 0, velocities: true });
const { tag, release } = passWindow(5).passes[0];
const rms = (samples, key) => Math.sqrt(mean(samples, (r) => r[key] ** 2));

function check(choice, frame, script, type, warm, swing) {
  const plan = scriptSlice(frames, 0, tag, script, [frame], "stride");
  if (choice !== "still") requestPivot(plan, choice);
  const trace = observePivot(type, frame, swing);
  if (warm) plan.start.preparation.onStride = trace.onStride;
  const states = [];
  const { attempts, shifts, contact } = executeSlice(plan, {
    observe: trace.observe,
    releaseSupport: trace.releaseSupport,
    record(team, i) {
      if (i <= frame)
        states.push(sliceState(team, frames, i).find((p) => p.id === holder));
    },
  });
  const [{ blocked }] = attempts;
  const tick = Math.round(frame / 10 / standing.dt);
  const player = states.at(-1);
  const grip = trace.held[tick];
  const velocity = new Vector3()
    .subVectors(grip.pos, trace.held[tick - 1].pos)
    .divideScalar(standing.dt);
  const defender = trace.samples[tick].find((p) => p.id === mark);
  const sample = {
    choice,
    frame,
    script,
    type,
    warm,
    swing,
    blocked,
    shifts,
    contact: contact?.t,
    bodyRms: rms(states, "positionError"),
    velocityRms: rms(states, "velocityError"),
    x: player.simX,
    y: player.simY,
    vx: player.simVx,
    vy: player.simVy,
    exitPositionError: player.positionError,
    exitVelocityError: player.velocityError,
    markerX: defender.x,
    markerY: defender.y,
    ...pivotReview(trace, frame),
    nx: grip.normal.x,
    ny: grip.normal.z,
    handVx: velocity.x,
    handVy: velocity.z,
    handVh: velocity.y,
  };
  if (blocked || shifts || contact) return sample;
  const shot = aimedPass(
    grip.pos.clone(),
    { x: target[0], y: target[1] },
    type,
  );
  const disc = new DiscRuntime();
  const launch = launchPass(
    disc,
    shot,
    { ...grip, id: holder, velocity },
    true,
  );
  let event;
  for (let i = tick; i < trace.samples.length; i++) {
    if (i > tick) disc.step(standing.dt);
    const { pos } = disc.state;
    const touch = standing.firstReach(
      trace.samples[i],
      { x: pos.x, y: pos.z, height: pos.y, ground: touchesGrass(disc.state) },
      { id: holder, team: 0 },
      disc.sinceRelease,
    );
    if (touch) {
      event = { ...touch, dt: (i - tick) * standing.dt };
      break;
    }
  }
  return {
    ...sample,
    exitSpeed: launch.exitSpeed,
    velocityChange: launch.velocityChange,
    firstEvent: event?.kind,
    ids: event?.ids?.join("/"),
    time: event?.dt,
  };
}

const rows = [];
for (const choice of ["still", ...Object.keys(opening.orders)]) {
  for (const frame of release)
    for (const script of ["sprint", "history"])
      for (const type of ["forehand", "backhand"])
        for (const warm of [true, false])
          for (const swing of [true, false])
            rows.push(check(choice, frame, script, type, warm, swing));
  console.log(choice, rows.length);
}
const columns = [...new Set([
  ...rows.flatMap(Object.keys), "exitSpeed", "velocityChange", "firstEvent", "ids", "time",
])];
writeFileSync("reports/pivot.csv", csvFormat(rows, columns) + "\n");
