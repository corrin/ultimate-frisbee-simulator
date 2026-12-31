import opening from "../examples/o6-pivot.json" with { type: "json" };
import { standing } from "./disc.js";
import { observeThrows, armMotion } from "./possession-pass.js";

// Mock decisions for O6. A stance request persists across other players'
// orders until the handler releases, changes stance or loses possession.
export function requestPivot(plan, choice) {
  if (
    plan.origin !== 0 ||
    plan.events[0]?.pivot?.holder !== opening.holder ||
    !Object.hasOwn(opening.orders, choice)
  )
    throw Error("Expected the opening O6 pivot");
  const [faceX, faceZ] = opening.face;
  for (const [at, targetX, targetZ, desiredSpeed] of opening.orders[choice]) {
    if (at > plan.end) continue;
    let event = plan.events.find((e) => e.at === at);
    if (!event) {
      event = { at };
      plan.events.push(event);
    }
    event.stance = { faceX, faceZ, targetX, targetZ, desiredSpeed };
  }
  plan.events.sort((a, b) => a.at - b.at);
}

// The movement engine and the rendered feet have independent support
// models. Record both before interpreting a grip as a possible release.
export function observePivot(
  type,
  frame = opening.release,
  swing = true,
  measure,
) {
  const { holder } = opening;
  const gesture = swing ? armMotion(holder, type, frame) : undefined;
  const feet = [];
  let actor,
    finished = false;
  const trace = observeThrows((t, anim) => {
    actor = anim.get(holder);
    gesture?.(t, anim);
  });
  return {
    ...trace,
    feet,
    onStride(p) {
      if (p.id === holder) return trace.prepareHandler(p);
    },
    releaseSupport(id) {
      if (id !== holder || finished) return trace.releaseSupport(id);
      const first = feet.findIndex((p) => p.pivotOn);
      if (first < 0 || feet.slice(first).some((p) => !p.pivotOn || !p.leftDown))
        return "Review animated pivot";
      return trace.releaseSupport(id);
    },
    observe(t, bodies, players, fired) {
      trace.observe(t, bodies, players, fired);
      measure?.(t, actor.rig.bones);
      if (finished) return;
      if (t >= frame / 10 - 1e-9) finished = true;
      const { L, R, pivotOn } = actor.feet;
      const body = bodies.find((b) => b.id === holder);
      const p = trace.held.at(-1);
      if (!p || p.t !== t) throw Error("Missing held disc at O6's pivot");
      feet.push({
        t,
        pivotOn,
        left: L.pos.clone(),
        right: R.pos.clone(),
        leftDown: L.contact,
        rightDown: R.contact,
        support: body.foot.contact ? body.foot.pos.clone() : null,
      });
    },
  };
}

export function pivotReview(trace, frame) {
  const { feet, held } = trace;
  const tick = Math.round(frame / 10 / standing.dt);
  if (tick >= feet.length) throw Error("Missing O6 stance sample");
  const sample = feet[tick];
  const earlier = feet.slice(1, tick + 1);
  const lock = earlier[0]?.support;
  const slip = earlier.find(
    (s) => !lock || !s.support || !s.support.equals(lock),
  );
  const firstLock = earlier.find((s) => s.pivotOn);
  const off = firstLock && earlier.find((s) => s.t > firstLock.t && !s.pivotOn);
  const { pos, gripFault } = held[tick];
  const fault = trace.interrupted.get(opening.holder);
  const interrupted = fault?.t <= sample.t ? fault : undefined;
  return {
    gripReview: gripFault?.kind,
    handAcross: gripFault && gripFault.high - gripFault.low,
    carryAt: held[tick].carryFault?.t,
    carryGap: held[tick].carryFault?.gap,
    interruptedAt: interrupted?.t,
    interruptedFoot: interrupted?.side,
    interruptedGap: interrupted?.gap,
    gripX: pos.x,
    gripY: pos.z,
    gripHeight: pos.y,
    heldUp: held[tick].normal.y,
    pivotX: sample.support?.x,
    pivotY: sample.support?.z,
    drift: lock && sample.support?.distanceTo(lock),
    firstSlip: slip?.t,
    firstRigLock: firstLock?.t,
    firstRigLoss: off?.t,
    rigLocked: sample.pivotOn,
    leftSupport: sample.leftDown,
    rightSupport: sample.rightDown,
    leftShift: lock ? sample.left.distanceTo(feet[1].left) : undefined,
    rightShift: lock ? sample.right.distanceTo(feet[1].right) : undefined,
    handSpeed: tick
      ? pos.distanceTo(held[tick - 1].pos) / standing.dt
      : undefined,
  };
}
