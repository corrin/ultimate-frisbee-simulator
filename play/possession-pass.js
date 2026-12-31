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
import { seatDisc, watchCarry } from "./grip.js";
import { leavingStance } from "./pivot-step.js";
import { standing } from "./disc.js";
import {
  DEFAULT_TIMING,
  chargePower,
  releaseQuality,
} from "../upstream/disc/src/input/Throw.ts";

// Upper.poseThrow reaches the release key 75 ms after the swing starts.
// The script controls the charge and fire requests. Animator supplies the grip.
export function armMotion(id, type, frame, aimYaw = Math.PI / 2) {
  const swing = Math.round((frame / 10 - 0.075) / standing.dt);
  const load = swing - Math.round(0.25 / standing.dt);
  if (load < 0) throw Error("No time for the throwing motion");
  return (t, anim) => {
    const tick = Math.round(t / standing.dt);
    // Animator.update advances the release clock before posing this tick.
    if (tick <= load || tick > swing + 1) return;
    const h = anim.get(id),
      hold = (Math.min(tick, swing) - load) * standing.dt;
    const command = {
      type,
      power: chargePower(hold, DEFAULT_TIMING),
      tilt: 0,
      aimYaw,
    };
    if (tick <= swing)
      h.setCharge({
        ...command,
        active: true,
        hold,
        targetHold: DEFAULT_TIMING.fullTime,
        maxHold: DEFAULT_TIMING.maxHold,
      });
    else
      h.release({
        ...command,
        fired: true,
        quality: releaseQuality(hold, DEFAULT_TIMING),
      });
  };
}

// Observe grips and standing reach independently of the scripted pivot timeline.
export function observeThrows(gesture) {
  const anim = new Animator({ detail: 0.65 }),
    samples = [],
    grips = new Map(),
    normals = new Map(),
    held = [];
  let plate, holder, carry;
  const interrupted = new Map(), transitions = [];
  function prepareHandler(p) {
    anim.add(laneRig(p), p, { id: p.id, handed: -1 });
    return (dt) => anim.update(dt);
  }
  function observe(t, bodies, players, fired) {
    const steps = [];
    for (const p of bodies) {
      if (!anim.get(p.id) && p.anchored) prepareHandler(p);
      const actor = anim.get(p.id);
      if (actor) {
        actor.carrying = p.anchored || p.id === fired;
        const check = leavingStance(actor);
        if (check) steps.push(check);
      }
    }
    gesture?.(t, anim);
    anim.update(t === 0 ? 0 : standing.dt);
    for (const check of steps) {
      const fault = check();
      if (fault && !interrupted.has(fault.id))
        interrupted.set(fault.id, { ...fault, t });
    }
    if (fired && interrupted.has(fired))
      throw Error("Release on an interrupted step");
    const carrier = fired ?? bodies.find((p) => p.anchored)?.id;
    if (carrier !== holder) {
      plate?.removeFromParent();
      plate = undefined;
      holder = carrier;
      carry = carrier == null ? undefined : watchCarry(anim.get(carrier));
    }
    if (carrier != null) {
      plate ??= seatDisc(anim, carrier);
      const pos = plate.getWorldPosition(new Vector3()),
        normal = plate.getWorldDirection(new Vector3());
      const carryFault = carry.observe(t, pos);
      if (carryFault?.t === t) transitions.push(carryFault);
      const gripFault = plate.userData.conflict;
      if (gesture) held.push({ t, pos, normal, carryFault, gripFault });
      if (fired && gripFault) throw Error(gripFault.kind);
      if (fired && carryFault) throw Error("Release on a carry transition");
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
  function releaseSupport(id) {
    if (interrupted.has(id)) return "Review interrupted step";
    if (holder === id) return carry?.blocked() ?? plate.userData.conflict?.kind;
  }
  return {
    observe,
    prepareHandler,
    grips,
    normals,
    samples,
    held,
    interrupted,
    transitions,
    releaseSupport,
  };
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
