import { Vector3, MathUtils } from "three";
import { Animator } from "../upstream/disc/src/entities/Animator.ts";
import { DiscRuntime } from "../upstream/disc/src/sim/DiscRuntime.ts";
import { solveRelease } from "../upstream/disc/src/sim/aero/ThrowSolver.ts";
import { powerForSpeed } from "../upstream/disc/src/sim/DiscPhysics.ts";
import {
  AIM_HEIGHT,
  makeAttributes,
  throwReleaseSpeed,
} from "../upstream/disc/src/sim/AI.ts";
import { Rng } from "../upstream/disc/src/sim/Rng.ts";
import { laneRig } from "./lane-rig.js";
import { seatDisc } from "./grip.js";
import { standing } from "./disc.js";

// Observe grips and standing reach independently of the scripted pivot timeline.
export function observeThrows(gesture) {
  const anim = new Animator({ detail: 0.65 }),
    samples = [],
    grips = new Map(),
    normals = new Map(),
    held = [];
  let plate, holder;
  function observe(t, bodies, players, fired) {
    for (const p of bodies) {
      if (!anim.get(p.id) && p.anchored)
        anim.add(laneRig(p), p, { id: p.id, handed: -1 });
      const actor = anim.get(p.id);
      if (actor) actor.carrying = p.anchored || p.id === fired;
    }
    gesture?.(t, anim);
    anim.update(t === 0 ? 0 : standing.dt);
    const carrier = fired ?? bodies.find((p) => p.anchored)?.id;
    if (carrier !== holder) {
      plate?.removeFromParent();
      plate = undefined;
      holder = carrier;
    }
    if (carrier != null) {
      plate ??= seatDisc(anim, carrier);
      const pos = plate.getWorldPosition(new Vector3()),
        normal = plate.getWorldDirection(new Vector3());
      if (gesture) held.push({ t, pos, normal });
      if (fired) {
        grips.set(Math.round(t * 10), pos);
        normals.set(Math.round(t * 10), normal);
      }
    }
    if (fired) {
      plate?.removeFromParent();
      plate = undefined;
      holder = undefined;
    }
    samples.push(players);
  }
  return { observe, grips, normals, samples, held };
}

export function aimedPass(from, target, type, power) {
  const aim = new Vector3(
    Math.round(target.x * 2) / 2,
    from.y,
    Math.round(target.y * 2) / 2,
  ).sub(from);
  const distance = aim.length();
  const attr = makeAttributes(new Rng(0x10c05eed), "handler");
  const speed = throwReleaseSpeed({ attr }, type, distance);
  const request = {
    from,
    aim: aim.normalize(),
    hand: "R",
    type,
    angle: 0.02,
    bank: 0,
    power: power ?? MathUtils.clamp(powerForSpeed(type, speed) * 1.02, 0.12, 1),
    spin: 0.45 + (0.55 * attr.throwPower) / 100,
  };
  const disc = new DiscRuntime();
  solveRelease(
    disc,
    request,
    Math.atan2(aim.x, aim.z),
    distance,
    AIM_HEIGHT,
    disc.wind,
  );
  return request;
}
