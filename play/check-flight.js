import { capturePass, catchSeeds, contest } from "./contest.js";
import { touchesGrass } from "./disc-volume.js";
import {
  AERO,
  THROW_SPECS,
  throwDisc,
  simulate,
  aeroProbe,
  FIXED_DT,
} from "../upstream/disc/src/sim/DiscPhysics.ts";
import { Vector3 } from "three";
import { scaleLinear, csvFormat, minIndex } from "d3";
import { writeFileSync } from "node:fs";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };
import { run } from "./run.js";
import { release, settled } from "./disc.js";
const frames = passage(play);
const origin = run(frames[0], play, settled).frames.find(
  (f) => f.t === play.pass.at,
).disc;
const last = frames.at(-1);
const target = last.players.find((p) => p.id === last.holder);
const distance = Math.hypot(target.x - origin.x, target.y - origin.y);
const spec = THROW_SPECS.backhand;

// Local +x points at the inferred catch site. Horizontal plate, still air.
function flight(power, pitch, dt, plane) {
  const s = throwDisc(
    "backhand",
    new Vector3(0, origin.height, 0),
    new Vector3(1, 0, 0),
    power,
    pitch - spec.elevation,
    play.pass.spin,
    { nose: -spec.nose, bank: -spec.bank },
  );
  const { lift, drag } = aeroProbe(s);
  const release = {
    power,
    pitch,
    dt,
    plane,
    speed: s.vel.length(),
    spin: s.omega.z,
    height: origin.height,
    lift,
    drag,
  };
  if (touchesGrass(s)) return { ...release, result: "ground" };
  for (let i = 0; i < 10 / dt; i++) {
    const before = s.pos.clone();
    simulate(s, dt);
    if (touchesGrass(s)) return { ...release, result: "ground" };
    if (s.pos.x >= plane) {
      const at = (a, b) => scaleLinear([before.x, s.pos.x], [a, b])(plane);
      const t = at(i * dt, (i + 1) * dt),
        height = at(before.y, s.pos.y),
        lateral = at(before.z, s.pos.z);
      return {
        ...release,
        result: "crossing",
        t,
        crossHeight: height,
        lateral,
        error: Math.hypot(height - origin.height, lateral),
        timeError: t - (last.t - play.pass.at),
      };
    }
  }
  throw Error("Flight timeout");
}

const density = AERO.rho;
try {
  AERO.rho = 0;
  const arc = flight(0.05, 0, FIXED_DT, 3);
  if (
    arc.result !== "crossing" ||
    arc.drag !== 0 ||
    arc.lift !== 0 ||
    Math.abs(arc.t - 3 / arc.speed) > 1e-9 ||
    Math.abs(arc.crossHeight - (origin.height - (9.81 * arc.t ** 2) / 2)) >
      0.0001 ||
    flight(0.05, 0, FIXED_DT, 7).result !== "ground"
  )
    throw Error("Vacuum fixture failed");
} finally {
  AERO.rho = density;
}
const rows = [];
for (const power of [0.05, 0.25, 0.5]) {
  for (const pitch of [-0.05, 0, 0.05]) {
    for (const step of [FIXED_DT, FIXED_DT / 2])
      rows.push(flight(power, pitch, step, distance));
  }
}
const best =
  rows[minIndex(rows, (r) => (r.dt === FIXED_DT ? r.error : undefined))];
rows.push(flight(best.power, best.pitch, FIXED_DT, 150));
if (rows.at(-1).result !== "ground") throw Error("Expected a miss");
writeFileSync("reports/flight.csv", csvFormat(rows) + "\n");
const replay = [];
for (const [model, plan] of Object.entries({
  champion: play,
  grid: {
    ...play,
    pass: {
      ...play.pass,
      aim: [target.x, target.y],
      power: best.power,
    },
  },
})) {
  for (const dt of [FIXED_DT, FIXED_DT / 2]) {
    const engine = { ...settled, dt };
    if (model === "grid")
      engine.release = (p, intent) =>
        release(p, intent, {
          angle: best.pitch - spec.elevation,
          bank: -spec.bank,
          nose: -spec.nose,
        });
    const trace = capturePass(frames[0], plan, engine);
    const trials = catchSeeds(256).map((seed) => contest(trace, seed));
    const first = trials[0];
    replay.push({
      model,
      dt,
      outcome: first.outcome,
      holder: first.holder,
      resolution: first.t,
      matched: trials.filter(
        (r) => !r.call && r.holder === last.holder && r.t <= last.t,
      ).length,
    });
  }
}
writeFileSync("reports/aim.csv", csvFormat(replay) + "\n");
