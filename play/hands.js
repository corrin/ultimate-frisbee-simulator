import { EventBus } from "../upstream/disc/src/core/Ctx.ts";
import { Animator } from "../upstream/disc/src/entities/Animator.ts";
import { DISC, THROW_SPECS } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { laneRig } from "./lane-rig.js";
import { seatDisc, watchCarry } from "./grip.js";
import { leavingStance, checkView } from "./pivot-step.js";
import {
  lineup,
  settled,
  release,
  RELEASE_REVIEW,
  releaseWindow,
} from "./disc.js";
import { Vector3, Sphere, Ray } from "three";

// A wrist point versus the disc's bounding sphere can only flag possible touches.
export function handContact(a, b) {
  const volume = new Sphere(new Vector3(), DISC.radius);
  if (volume.containsPoint(a)) return 0;
  const delta = b.clone().sub(a);
  const length = delta.length();
  if (!length) return;
  const hit = new Ray(a, delta.normalize()).intersectSphere(
    volume,
    new Vector3(),
  );
  if (hit && a.distanceTo(hit) <= length) return a.distanceTo(hit) / length;
}

export function markTrial(options = {}) {
  return prepareMark(options, false);
}

// Offline trajectory comparison. Keep the invalid grip attached to every
// diagnostic launch, including the trials that retain the held plane.
export function markProbe(options = {}) {
  return prepareMark(options, true);
}

function prepareMark({
  side = -1,
  force = 1,
  at = 0.8,
  movement = settled,
  dt = movement.dt,
  requested,
  flat = true,
  keepPlane = false,
  trackMark = true,
}, probe) {
  const anim = new Animator({ detail: 0.65 });
  const events = new EventBus();
  anim.bindEvents(events);
  const hands = [];
  let grip, previousGrip, span, charge, plate, previousMark, carry;
  const normal = new Vector3();
  const engine = {
    ...movement,
    dt,
    firstReach(players, disc, thrower, elapsed) {
      if (trackMark && !disc.ground && releaseWindow(elapsed)) {
        const mark = hands
          .at(-1)
          .map((wrist) => new Vector3(disc.x, disc.height, disc.y).sub(wrist));
        const crossing = mark.some(
          (end, i) => handContact(previousMark?.[i] ?? end, end) !== undefined,
        );
        previousMark = mark;
        if (crossing) return { kind: RELEASE_REVIEW, ids: [8], wrist: true };
      }
      return movement.firstReach(players, disc, thrower, elapsed);
    },
    lineup(start, present) {
      const handlerId = start.holder;
      if (trackMark && handlerId !== 7) throw Error("Mark drill requires O7");
      const team = movement.lineup(start, (t, players, disc, held) => {
        if (held !== undefined) return present(t, players, disc, held);
        if (!anim.get(handlerId)) {
          for (const p of players.filter(
            (p) => p.id === handlerId || (trackMark && p.id === 8),
          )) {
            const rig = laneRig(p);
            if (p.id === handlerId) {
              const m = rig.measure;
              span =
                m.shoulderHalfWidth +
                m.upperArm +
                m.foreArm +
                m.hand +
                DISC.radius;
            }
            anim.add(rig, p, {
              id: p.id,
              handed: p.id === handlerId ? side : -1,
            });
          }
        }
        const handler = anim.get(handlerId);
        handler.carrying = players.find((p) => p.id === handlerId).anchored;
        if (charge) {
          charge.hold += dt;
          events.emit("disc:charge", charge);
        }
        if (trackMark)
          anim.get(8).marking = hands.length >= Math.ceil(at / dt) ? force : 0;
        const step = leavingStance(handler);
        const defender = trackMark ? leavingStance(anim.get(8)) : undefined;
        anim.update(t === 0 ? 0 : dt);
        checkView(step?.());
        checkView(defender?.());
        if (trackMark) {
          const wrists = [new Vector3(), new Vector3()];
          if (
            !anim.handWorld(8, -1, wrists[0]) ||
            !anim.handWorld(8, 1, wrists[1])
          )
            throw Error("Missing mark hand");
          hands.push(wrists);
        }
        previousGrip = grip;
        plate ??= seatDisc(anim, handlerId);
        grip = plate.getWorldPosition(new Vector3());
        plate.getWorldDirection(normal);
        carry ??= watchCarry(handler);
        carry.observe(t, grip);
      });

      if (!trackMark) team.present(0);
      return {
        ...team,
        throwingHand() {
          const wrist = new Vector3();
          if (anim.handWorld(handlerId, side, wrist)) return wrist;
        },
        gesture(action) {
          if (action === "windup") {
            charge = {
              playerId: handlerId,
              active: true,
              hold: 0,
              type: "backhand",
            };
          } else if (action === "fake" && charge) {
            charge = undefined;
            events.emit("disc:charge", {
              playerId: handlerId,
              active: false,
              fake: true,
            });
          } else throw Error("Invalid thrower gesture");
        },
        heldDisc: () =>
          grip && {
            x: grip.x,
            y: grip.z,
            height: grip.y,
            normal: normal.toArray(),
          },
        present: present && team.present,
        advance(orders, step) {
          team.advance(orders, step);
          team.present();
        },
        releaseBlock(id, pivot) {
          const blocked = team.releaseBlock(id, pivot) ?? carry?.blocked();
          if (blocked) return blocked;
          const p = team.read().find((p) => p.id === id);
          const target = requested ?? grip;
          if (!target || Math.hypot(target.x - p.x, target.z - p.y) > span)
            return "Beyond arm span";
          if (requested && !requested.equals(grip)) return "Unsupported grip";
          if (!probe) return plate.userData.conflict?.kind;
        },
      };
    },
    release(p, pass) {
      const gripReview = plate?.userData.conflict?.kind;
      if (!plate) throw Error("Missing throwing grip");
      if (!probe && gripReview) throw Error(gripReview);
      charge = undefined;
      anim.get(p.id).release({
        fired: true,
        type: pass.type,
        power: pass.power,
        quality: 1,
        tilt: 0,
        aimYaw: Math.atan2(pass.aim[0] - p.x, pass.aim[1] - p.y),
      });
      const spec = THROW_SPECS[pass.type];
      return release({ x: grip.x, height: grip.y, y: grip.z }, pass, {
        grip: {
          id: p.id,
          gripReview,
          pos: grip,
          normal,
          velocity:
            previousGrip && grip.clone().sub(previousGrip).divideScalar(dt),
        },
        keepPlane,
        hand: side === 1 ? "L" : "R",
        angle: flat ? -spec.elevation : 0,
        nose: flat ? -spec.nose : 0,
        bank: flat ? -spec.bank : 0,
      });
    },
  };
  return { engine, hands };
}

export function sweep(trace, hands, dt) {
  let closest = Infinity,
    touch;
  for (const side of [0, 1]) {
    let previous;
    for (const { disc, t } of trace.samples) {
      const wrist = hands[Math.round(t / dt) - 1][side];
      const relative = new Vector3(disc.x, disc.height, disc.y).sub(wrist);
      closest = Math.min(closest, relative.length());
      if (previous) {
        const f = handContact(previous, relative);
        if (f !== undefined)
          touch = Math.min(touch ?? Infinity, t - dt + f * dt);
      }
      previous = relative;
    }
  }
  return { touch, closest };
}

// Each replay owns the thrower's rig, including reverse-registration checks.
export function probeGrip(movement, keepPlane = false) {
  return {
    ...movement,
    lineup(start, present) {
      const { engine } = markProbe({
        movement,
        trackMark: false,
        flat: false,
        keepPlane,
      });
      return {
        ...engine.lineup(start, present),
        releaseFlight: engine.release,
      };
    },
  };
}
export const gripRelease = probeGrip(settled);
export const heldPlane = probeGrip(settled, true);

// Ask each moving player to use TeamAI's stop request at the target.
export const gripStops = probeGrip({
  ...settled,
  lineup(start, present) {
    const runners = start.players
      .filter((p) => p.id !== start.holder)
      .map((p) => p.id);
    return lineup(start, true, present, runners);
  },
});
