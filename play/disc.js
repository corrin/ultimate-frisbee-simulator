import { Vector3 } from "three";
import { touchesGrass } from "./disc-volume.js";
import { watchCover, CATCH_REACH } from "./contact.js";
import { STANDING_CATCH_FLOOR } from "../upstream/disc/src/sim/Rules.ts";
import { makeFeet, updateFeet } from "../upstream/disc/src/entities/anim/Feet.ts";
import { GAIT_MIN_SPEED } from "../upstream/disc/src/sim/move/Gait.ts";
import { Locomotion, derive } from "../upstream/disc/src/sim/Locomotion.ts";
import { TeamAI } from "../upstream/disc/src/sim/AI.ts";
import { Rng } from "../upstream/disc/src/sim/Rng.ts";
import { FIXED_DT, simulate } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { DiscRuntime } from "../upstream/disc/src/sim/DiscRuntime.ts";
import { launchPass } from "./handoff.js";

// Keep running on the incoming line until a decision calls for a change.
// Only the motor uses this player's physical feedback.
export function coast(p) {
  return {
    id: p.id,
    targetX: p.pos.x + 3 * p.vel.x,
    targetZ: p.pos.z + 3 * p.vel.z,
    mode: "sprint",
    desiredSpeed: Math.hypot(p.vel.x, p.vel.z),
    arriveRadius: 0,
  };
}

// Locomotion accepts poses such as pivot and mark. Only its five running
// gaits have a modeCap in move/Attributes.ts.
const gaits = new Set(["sprint", "run", "jog", "shuffle", "backpedal"]);

export function arrivalOrder(p, order) {
  if (!gaits.has(order.mode)) return order;
  // intentToDesired tapers only explicit speeds. Radii follow TeamAI.intent.
  return {
    ...order,
    desiredSpeed: derive(p.attr, p.stamina, p.vel.length(), order.mode).modeCap,
    arriveRadius: order.mode === "sprint" ? 0.6 : 1.1,
  };
}

// Use only the upstream intent formatter's braking request. The lane
// owns the target, heading and timing. No team policy or world is run.
function settleOrder(formatter, p, order, dt) {
  const actor = {
    id: p.id,
    team: p.team,
    energy: p.stamina / 100,
    attr: { ...p.attr, acceleration: p.attr.accel },
    pos: { x: 48.77 / 2 - p.pos.z, z: p.pos.x - 109.73 / 2 },
    vel: { x: -p.vel.z, z: p.vel.x },
  };
  const { desiredSpeed, arriveRadius } = formatter.intent(
    actor,
    48.77 / 2 - order.targetZ,
    order.targetX - 109.73 / 2,
    0,
    0,
    order.mode,
    1,
    null,
    { role: "cutter", state: "receive", lane: null },
    dt,
    true,
  );
  return { ...order, desiredSpeed, arriveRadius };
}

export function lineup(...args) {
  return makeTeam({}, ...args);
}

// Locomotion's visual spacing translates both hips and planted feet without
// changing velocity. Only offline comparisons can use that behaviour.
export function separationControl(...args) {
  return makeTeam({ separate: true }, ...args);
}

// Offline surface trials use the motor's one-athlete collision list for
// each stride. The moving-mesh review owns stops between athletes.
export function unopposedStrides(start) {
  if (start.holder != null) throw Error("An isolated stride cannot resolve a mark on a pivot");
  return makeTeam({ individual: true }, start, true);
}

// A cutter can ask to sprint while watching the disc. Locomotion's
// directional classifier calls every forward gait "run" (78% cap).
// Preserve a sprint request only in that class. resolveMode is internal
// to the upstream TS class, so exercise all three cases on engine updates.
function moveRunner(motor, p, order, dt) {
  if (!p.anchored && order.mode === "sprint" && order.faceX !== undefined && order.faceZ !== undefined) {
    const move = motor.intentToDesired(p, order);
    if (move.dir) {
      const gait = motor.resolveMode(p, { ...move, mode: "auto" }, move.dir.x, move.dir.z);
      if (gait !== "run") move.mode = gait;
    }
    return motor.step(p, move, dt);
  }
  return motor.stepIntent(p, order, dt);
}

function makeTeam({ separate = false, individual = false }, start, arrival = false, present, settleId, untaperedId) {
  const motor = new Locomotion();
  motor.separate = separate;
  const settleIds = new Set(
    Array.isArray(settleId) ? settleId : settleId == null ? [] : [settleId],
  );
  const formatter = settleIds.size
    ? new TeamAI(0, 1, new Rng(0x10c05eed))
    : null;
  const hits = [];
  const steps = new Set();
  const plants = [];
  const cutExits = [];
  const support = new Map();
  let holder = start.holder,
    locked,
    travel,
    airbornePivot = false;
  function changeHolder(id) {
    if (id === holder) return;
    holder = id;
    locked = undefined;
    travel = undefined;
    airbornePivot = false;
  }
  // UFA 13.2.5 applies throughout the pivot. A foot dragged back to
  // its original spot before the release still needs review.
  function inspectPivot(dt) {
    if (holder == null || travel) return;
    const pivot = motor.pivotOf(holder);
    if (!locked) locked = pivot;
    else if (!pivot || pivot.x !== locked.x || pivot.z !== locked.z)
      travel = "Travel";
    if (!pivot || travel || airbornePivot) return;
    const p = motor.get(holder);
    // Locomotion forces foot.contact on lock. During a running stride
    // Feet determines both contacts from the current phase and gait,
    // independently of the forced pin or any rendered pose.
    if (Math.hypot(p.vel.x, p.vel.z) >= GAIT_MIN_SPEED) {
      const feet = makeFeet();
      updateFeet(feet, p, dt, null);
      airbornePivot = !feet.L.contact && !feet.R.contact;
    }
  }
  for (const { id, x, y, team, facing, stature } of start.players) {
    if (stature !== undefined && (!Number.isFinite(stature) || stature <= 0))
      throw Error("Invalid receiver stature");
    const p = motor.create({ id, team, facing, pos: new Vector3(x, 0, y),
      ...(stature !== undefined && { attr: { height: stature } }) });
    // Each runner can enter with a motor-generated stride. Preparation
    // precedes the shared world, including its contact and pivot clock.
    if (start.preparation) {
      const { orders, playerTicks, onStride } = start.preparation;
      const ticks = playerTicks?.[id] ?? start.preparation.ticks;
      const order = orders.find((o) => o.id === id);
      if (!order || !Number.isInteger(ticks) || ticks <= 0)
        throw Error("Missing stride preparation");
      const pose = onStride?.(p);
      for (let i = 0; i < ticks; i++) {
        if (p.air.airborne) motor.step(p, {}, FIXED_DT);
        else moveRunner(motor, p, order, FIXED_DT);
        pose?.(FIXED_DT);
      }
    }
    p.anchored = id === start.holder;
  }
  motor.attach({
    events: {
      emit(type, payload) {
        if (type === "player:contact") hits.push(payload);
        if (type === "player:footstep") steps.add(payload.id);
        if (type === "player:footstep" && payload.hard) {
          const prev = support.get(payload.id);
          plants.push({
            id: payload.id,
            foot: payload.foot,
            speed: payload.speed,
            previous: prev?.foot ?? null,
            shift:
              prev?.foot === payload.foot
                ? Math.hypot(payload.pos.x - prev.x, payload.pos.z - prev.z)
                : null,
          });
        }
      },
    },
  });
  return {
    pivot: (id) => motor.pivotOf(id),
    releaseBlock(id, established) {
      const p = motor.get(id),
        current = motor.pivotOf(id);
      if (!p.anchored || !motor.isAvailable(p) || p.air.airborne || p.prone)
        return "Unavailable thrower";
      if (!established || !current || !p.foot.contact)
        return "No established pivot";
      if (
        ![
          established.x,
          established.z,
          current.x,
          current.z,
          p.pos.lengthSq(),
          p.vel.lengthSq(),
          p.foot.pos.lengthSq(),
        ].every(Number.isFinite)
      )
        return "Invalid pivot";
      if (travel || current.x !== established.x || current.z !== established.z)
        return "Travel";
      if (airbornePivot) return "Review airborne pivot";
    },
    catchBodies: () =>
      motor.players.map(
        ({
          id,
          radius,
          pos,
          vel,
          groundY,
          hipHeight,
          attr,
          state,
          air,
          prone,
        }) => ({
          id,
          radius,
          pos: pos.clone(),
          vel: vel.clone(),
          groundY,
          hipHeight,
          attr,
          state,
          air: { airborne: air.airborne },
          prone,
        }),
      ),
    watchCover: () => watchCover(motor, start.holder),
    planted: (id) => steps.has(id),
    takeHits: () => hits.splice(0),
    takePlants: () => plants.splice(0),
    takeCutExits: () => cutExits.splice(0),
    present:
      present && ((t, disc, held) => present(t, motor.players, disc, held)),
    advance(orders, dt) {
      const current = new Map(orders.map((order) => [order.id, order]));
      if (current.size !== orders.length)
        throw Error("Multiple movement orders for the same player in one tick");
      for (const id of current.keys())
        if (!motor.get(id))
          throw Error("Unknown player in the movement orders");
      steps.clear();
      for (const { id, foot } of motor.players) {
        support.set(
          id,
          foot.contact
            ? { foot: foot.planted, x: foot.pos.x, z: foot.pos.z }
            : null,
        );
      }
      // A gather or get-up can remove steering, but the speed remaining
      // at the end of the motor step must account for the distance covered.
      const committed = motor.players.filter((p) => !p.air.airborne &&
        (p.state === "jump" || p.state === "layout" || p.state === "recovery"))
        .map((p) => ({ p, state: p.state, x: p.pos.x, y: p.pos.z }));
      const planted = motor.players.filter((p) => p.state === "cut")
        .map((p) => ({ p, vx: p.vel.x, vy: p.vel.z }));
      for (const p of motor.players) {
        // Locomotion.stepAir adds horizontal thrust for any desired direction,
        // even from an idle target. Only ground contact permits a new cut.
        if (p.air.airborne) {
          motor.step(p, {}, dt);
          continue;
        }
        const order = current.get(p.id) ?? { id: p.id, mode: "idle" };
        if (
          !arrival ||
          !gaits.has(order.mode) ||
          order.desiredSpeed !== undefined ||
          order.id === untaperedId
        ) {
          moveRunner(motor, p, order, dt);
          continue;
        }
        const body = { x: p.pos.x, y: p.pos.z, vx: p.vel.x, vy: p.vel.z };
        if (arrival.heading && (!arrival.defenseOnly || p.team === 1)) {
          motor.step(p, arrival.heading(body, order), dt);
          continue;
        }
        const intent =
          formatter && settleIds.has(order.id)
            ? settleOrder(formatter, p, order, dt)
            : typeof arrival === "function"
              ? arrival(body, order, p.team)
              : null;
        moveRunner(motor, p, intent ?? arrivalOrder(p, order), dt);
      }
      for (const { p, state, x, y } of committed) {
        const dx = p.pos.x - x, dy = p.pos.z - y;
        const lost = Math.hypot(dx - p.vel.x * dt, dy - p.vel.z * dt);
        if (!(lost <= 1e-9)) {
          const detail = { id: p.id, state, dt, dx, dy, vx: p.vel.x, vy: p.vel.z, lost };
          throw new RangeError("Invalid committed stride " + JSON.stringify(detail));
        }
      }
      // Locomotion.endCut removes speed in one step, independently of
      // dt. Inspect the change before any possible player impact.
      for (const { p, vx, vy } of planted)
        if (p.state !== "cut")
          cutExits.push({
            kind: "Cut impulse", id: p.id, dt, vx, vy,
            afterX: p.vel.x, afterY: p.vel.z,
            delta: Math.hypot(p.vel.x - vx, p.vel.z - vy),
          });
      if (individual) {
        for (const p of motor.players) motor.resolveCollisions(dt, [p]);
      } else motor.resolveCollisions(dt);
      inspectPivot(dt);
    },
    release(id) {
      motor.get(id).anchored = false;
      if (holder === id) changeHolder(undefined);
    },
    replayPivot(holder) {
      changeHolder(holder);
      for (const p of motor.players) p.anchored = p.id === holder;
    },
    read: () =>
      motor.players.map((p) => ({
        id: p.id,
        team: p.team,
        radius: p.radius,
        x: p.pos.x,
        y: p.pos.z,
        stature: p.attr.height,
        height: p.pos.y,
        speed: p.vel.length(),
        stamina: p.stamina,
        reach: motor.reachAt(p),
        fallen: !!p.prone || p.state === "fall",
        available: motor.isAvailable(p),
      })),
  };
}

export function release(
  p,
  { type, aim, power, spin },
  { angle = 0, bank = 0, nose = 0, hand, grip, keepPlane } = {},
) {
  const from = new Vector3(p.x, p.height, p.y);
  const direction = new Vector3(aim[0] - p.x, 0, aim[1] - p.y);
  if (!direction.lengthSq() || ![power, spin].every((v) => v >= 0 && v <= 1))
    throw Error("Invalid release");
  const disc = new DiscRuntime();
  const handoff = launchPass(
    disc,
    {
      type,
      from,
      aim: direction,
      power,
      angle,
      spin,
      bank,
      nose,
      hand,
    },
    grip,
    keepPlane,
  );
  const { state } = disc;
  let landed = touchesGrass(state);
  return {
    handoff,
    catchVelocity: () => state.vel.clone(),
    advance(dt) {
      if (landed) return;
      simulate(state, dt);
      landed = touchesGrass(state);
    },
    read: () => ({
      x: state.pos.x,
      y: state.pos.z,
      height: state.pos.y,
      orientation: state.orient.toArray(),
      ground: landed,
    }),
  };
}

export const RELEASE_REVIEW = "Review release contact";
export const releaseWindow = (elapsed) =>
  elapsed >= 0 && elapsed <= 0.1 + 1e-10;

// Game.tryCatch waits 100 ms before awarding a catch. Another player's
// body can obstruct the release during that interval.
export function firstReach(players, disc, thrower, elapsed) {
  if (disc.ground) return { kind: "Ground" };
  if (elapsed < 0) return;
  const early = releaseWindow(elapsed);
  const hands = players.filter(
    (p) =>
      p.id !== thrower.id &&
      (early || p.available) &&
      disc.height <= p.reach &&
      Math.hypot(p.x - disc.x, p.y - disc.y) <= CATCH_REACH,
  );
  if (!hands.length) return;
  if (early) return { kind: RELEASE_REVIEW, ids: hands.map((p) => p.id) };
  const kind =
    hands.length > 1
      ? "Contested"
      : hands[0].team === thrower.team
        ? "Offensive reach"
        : "Defensive reach";
  return { kind, ids: hands.map((p) => p.id) };
}

export const components = {
  dt: FIXED_DT,
  lineup: (start, present) => lineup(start, false, present),
  release,
  firstReach,
};
export const arrival = {
  ...components,
  lineup: (start, present) => lineup(start, true, present),
};

// The lane script contains movement only. Game.tryCatch treats defenders
// without a bid, jump or catch action as passive within 0.55 m.
export function standingReach(players, disc, thrower, elapsed) {
  if (disc.ground) return { kind: "Ground" };
  if (!releaseWindow(elapsed) && disc.height < STANDING_CATCH_FLOOR) return;
  const eligible = players.filter(
    (p) =>
      p.team === thrower.team || Math.hypot(p.x - disc.x, p.y - disc.y) <= 0.55,
  );
  return firstReach(eligible, disc, thrower, elapsed);
}

export const standing = { ...arrival, firstReach: standingReach };
export const settled = {
  ...standing,
  lineup: (start, present) => lineup(start, true, present, 2),
};
