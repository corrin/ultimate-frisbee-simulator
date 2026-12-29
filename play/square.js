import { Locomotion } from "../upstream/disc/src/sim/Locomotion.ts";
import { labArrival, labHeading } from "./lab-contest.js";
import { Vector2 } from "three";
import { arrivalOrder, components } from "./disc.js";
import play from "../examples/square.json" with { type: "json" };
import tracked from "../examples/square-start.json" with { type: "json" };

const { dt } = components;
const initial = play.players.U9;

function approach(source) {
  const incoming = new Vector2(
    ...(source ? tracked.velocity_m_s : initial.velocity_m_s),
  );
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

export function entryTicks(source = false) {
  const { p, advance } = approach(source);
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

export function square(entry, name = "lane", source = false) {
  if (!["lane", "jog", "combined", "heading"].includes(name))
    throw Error("Unknown U9 motor");
  const { motor, p, advance } = approach(source);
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
    const order = {
      id: p.id,
      mode: name === "jog" ? "jog" : "run",
      targetX: x - dx,
      targetZ: z - dz,
    };
    const foot = p.foot.contact ? p.foot.planted : null;
    const velocity = p.vel.clone();
    const lastPlant = p.foot.t;
    const lastPos = p.foot.pos.clone();
    const feedback = { x: p.pos.x, y: p.pos.z, vx: p.vel.x, vy: p.vel.z };
    if (name === "heading") {
      motor.step(p, labHeading(feedback, order), dt);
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

export function squareTrials(name = "lane", source = false) {
  return {
    play,
    dt,
    source: source ? tracked : undefined,
    trials: entryTicks(source).map((tick) => square(tick, name, source)),
  };
}
