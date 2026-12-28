import { Locomotion } from "../upstream/disc/src/sim/Locomotion.ts";
import { labArrival, labHeading } from "./lab-contest.js";
import { Vector2 } from "three";
import {
  arrivalOrder,
  components,
  cutFormatter,
  settledHeading,
} from "./disc.js";
import play from "../examples/square.json" with { type: "json" };

const { dt } = components;
const initial = play.players.U9;
const incoming = new Vector2(...initial.velocity_m_s);

function approach() {
  const motor = new Locomotion();
  const p = motor.create({ id: 9, facing: Math.atan2(incoming.x, incoming.y) });
  const dir = incoming.clone().normalize();
  const move = {
    mode: "run",
    speed: incoming.length(),
    dir: { x: dir.x, z: dir.y },
  };
  return { motor, p, advance: () => motor.step(p, move, dt) };
}

export function entryTicks() {
  const { p, advance } = approach();
  const plants = [];
  for (let tick = 1; tick <= Math.round(6 / dt); tick++) {
    const last = p.foot.t;
    advance();
    if (tick > Math.round(3 / dt) && p.foot.t > last) plants.push(tick);
    if (plants.length === 3)
      return Array.from({ length: tick - plants[0] }, (_, i) => plants[0] + i);
  }
  throw Error("Missing U9 run-in plants");
}

export function square(entry, name = "lane") {
  if (!["lane", "combined", "heading", "settle"].includes(name))
    throw Error("Unknown U9 motor");
  const formatter = name === "settle" ? cutFormatter() : null;
  const { motor, p, advance } = approach();
  for (let i = 0; i < entry; i++) advance();
  const dx = initial.xy_m[0] - p.pos.x,
    dz = initial.xy_m[1] - p.pos.z;
  const samples = [],
    plants = [];
  let maxShift = 0;
  let maxUnsupportedChange = 0;
  const prior = p.foot.pos.clone();
  let entryPlant;
  let decision = 0;
  const end = Math.round((play.end_s - play.start_s) / dt);
  for (let i = 0; i <= end; i++) {
    const next = play.decisions[decision + 1];
    if (next && i === Math.round((next.at_s - play.start_s) / dt)) decision++;
    if (i % Math.round(0.1 / dt) === 0)
      samples.push({
        tick: i,
        x: p.pos.x + dx,
        y: p.pos.z + dz,
        vx: p.vel.x,
        vy: p.vel.z,
        foot: p.foot.planted,
        contact: p.foot.contact,
        phase: p.foot.phase,
        stamina: p.stamina,
        state: p.state,
        decision,
      });
    if (i === end) break;
    const [x, z] = play.decisions[decision].target_m;
    const order = { id: p.id, mode: "run", targetX: x - dx, targetZ: z - dz };
    const foot = p.foot.contact ? p.foot.planted : null;
    const velocity = p.vel.clone();
    const lastPlant = p.foot.t;
    const lastPos = p.foot.pos.clone();
    const feedback = { x: p.pos.x, y: p.pos.z, vx: p.vel.x, vy: p.vel.z };
    if (name === "heading" || formatter) {
      const heading = labHeading(feedback, order);
      motor.step(
        p,
        formatter
          ? settledHeading(motor, formatter, p, order, dt, heading, dx, dz)
          : heading,
        dt,
      );
      motor.resolveCollisions(dt);
    } else
      motor.apply(
        [
          name === "combined"
            ? labArrival(feedback, order)
            : arrivalOrder(p, order),
        ],
        dt,
      );
    if (!foot && !p.foot.contact)
      maxUnsupportedChange = Math.max(
        maxUnsupportedChange,
        Math.hypot(p.vel.x - velocity.x, p.vel.z - velocity.z),
      );
    if (foot === p.foot.planted && p.foot.contact)
      maxShift = Math.max(maxShift, lastPos.distanceTo(p.foot.pos));
    if (p.foot.t !== lastPlant) {
      plants.push({
        tick: i + 1,
        hard: p.foot.hard,
        previous: foot,
        foot: p.foot.planted,
        shift: foot === p.foot.planted ? lastPos.distanceTo(p.foot.pos) : null,
      });
    }
    if (i === 0)
      entryPlant = {
        foot: p.foot.planted,
        hard: p.foot.hard,
        contact: p.foot.contact,
        displacement:
          p.foot.planted === samples[0].foot && samples[0].contact
            ? prior.distanceTo(p.foot.pos)
            : null,
      };
    if (p.prone || p.state === "fall" || p.state === "recovery")
      throw Error("U9 fell at " + i);
  }
  return { entry, samples, entryPlant, plants, maxShift, maxUnsupportedChange };
}

export function squareTrials(name = "lane") {
  return { play, dt, trials: entryTicks().map((tick) => square(tick, name)) };
}
