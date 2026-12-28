import { Vector3 } from "three";
import { watchCover, CATCH_REACH } from "./contact.js";
import { STANDING_CATCH_FLOOR } from "../upstream/disc/src/sim/Rules.ts";
import { Locomotion, derive } from "../upstream/disc/src/sim/Locomotion.ts";
import {
  FIXED_DT,
  throwDisc,
  simulate,
} from "../upstream/disc/src/sim/DiscPhysics.ts";

export function arrivalOrder(p, order) {
  // intentToDesired tapers only explicit speeds. Radii follow TeamAI.intent.
  return {
    ...order,
    desiredSpeed: derive(p.attr, p.stamina, p.vel.length(), order.mode).modeCap,
    arriveRadius: order.mode === "sprint" ? 0.6 : 1.1,
  };
}

export function lineup(start, arrival = false, present) {
  const motor = new Locomotion();
  const hits = [];
  const plants = [];
  const support = new Map();
  motor.attach({
    events: {
      emit(type, payload) {
        if (type === "player:contact") hits.push(payload);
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
  for (const { id, x, y, team } of start.players) {
    const p = motor.create({ id, team, pos: new Vector3(x, 0, y) });
    p.anchored = id === start.holder;
  }
  return {
    catchBodies: () =>
      motor.players.map(
        ({ id, pos, vel, groundY, hipHeight, attr, state, air, prone }) => ({
          id,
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
    takeHits: () => hits.splice(0),
    takePlants: () => plants.splice(0),
    present:
      present && ((t, disc, held) => present(t, motor.players, disc, held)),
    advance(orders, dt) {
      for (const { id, foot } of motor.players) {
        support.set(
          id,
          foot.contact
            ? { foot: foot.planted, x: foot.pos.x, z: foot.pos.z }
            : null,
        );
      }
      if (!arrival) return motor.apply(orders, dt);
      motor.apply(
        orders.map((order) => {
          if (order.mode === "idle") return order;
          return arrivalOrder(motor.get(order.id), order);
        }),
        dt,
      );
    },
    release(id) {
      motor.get(id).anchored = false;
    },
    read: () =>
      motor.players.map((p) => ({
        id: p.id,
        team: p.team,
        radius: p.radius,
        x: p.pos.x,
        y: p.pos.z,
        height: p.pos.y,
        speed: p.vel.length(),
        stamina: p.stamina,
        reach: motor.reachAt(p),
        available: motor.isAvailable(p),
      })),
  };
}

export function release(p, { type, aim, power, spin }) {
  const from = new Vector3(p.x, p.height, p.y);
  const direction = new Vector3(aim[0] - p.x, 0, aim[1] - p.y);
  if (!direction.lengthSq() || ![power, spin].every((v) => v >= 0 && v <= 1))
    throw Error("Invalid release");
  const state = throwDisc(type, from, direction, power, 0, spin);
  return {
    catchVelocity: () => state.vel.clone(),
    advance: (dt) => simulate(state, dt),
    read: () => ({
      x: state.pos.x,
      y: state.pos.z,
      height: state.pos.y,
      orientation: state.orient.toArray(),
      ground: state.touchedGround,
    }),
  };
}

// Standing reach and release dead time follow disc/src/sim/Game.ts.
// Multiple reachable hands leave possession unresolved.
export function firstReach(players, disc, thrower, elapsed) {
  if (disc.ground) return { kind: "Ground" };
  if (elapsed <= 0.1) return;
  const hands = players.filter(
    (p) =>
      p.id !== thrower.id &&
      p.available &&
      disc.height <= p.reach &&
      Math.hypot(p.x - disc.x, p.y - disc.y) <= CATCH_REACH,
  );
  if (!hands.length) return;
  const kind =
    hands.length > 1
      ? "Contested"
      : hands[0].team === thrower.team
        ? "Offensive reach"
        : "Defensive reach";
  return { kind, ids: hands.map((p) => p.id) };
}

export const components = { dt: FIXED_DT, lineup, release, firstReach };
export const arrival = {
  ...components,
  lineup: (start) => lineup(start, true),
};

// The lane script contains movement only. Game.tryCatch treats defenders
// without a bid, jump or catch action as passive within 0.55 m.
export function standingReach(players, disc, thrower, elapsed) {
  if (disc.ground) return { kind: "Ground" };
  if (disc.height < STANDING_CATCH_FLOOR) return;
  const eligible = players.filter(
    (p) =>
      p.team === thrower.team || Math.hypot(p.x - disc.x, p.y - disc.y) <= 0.55,
  );
  return firstReach(eligible, disc, thrower, elapsed);
}

export const standing = { ...arrival, firstReach: standingReach };
