import { Game } from "../upstream/ultimate-sim/src/game/game.js";
import {
  BODY,
  W,
  L,
  playerAttrs,
} from "../upstream/ultimate-sim/src/game/rules.js";
import { defaultGameConfig } from "../upstream/ultimate-sim/src/game/sets.js";
import { push, runToward } from "../upstream/ultimate-sim/src/game/move.js";
import { reviewContact } from "./run.js";

// Lab predicts one native tick on private body feedback. The disc motor
// receives requests and owns the resulting movement.
function predict(body, order) {
  const p = { ...body };
  const attrs = playerAttrs();
  const request = runToward(
    p,
    attrs,
    { x: order.targetX, y: order.targetZ },
    attrs.vmax,
    { stop: true },
  );
  push(p, request, attrs, labDt);
  return p;
}

export function labHeading(body, order) {
  const p = predict(body, order);
  return {
    mode: order.mode,
    dir: { x: p.vx, z: p.vy },
    speed: Math.hypot(p.vx, p.vy),
  };
}

export function labArrival(body, order) {
  const p = predict(body, order);
  return { ...order, desiredSpeed: Math.hypot(p.vx, p.vy), arriveRadius: 0 };
}
const labDt = defaultGameConfig().dt;

// The UFA pitch is wider than the Cutting Lab pitch. Translate the local
// contest to midfield without scaling the players, distances or clock.
export function labContest(starts, cutter) {
  const origin = starts.find((p) => p.id === cutter);
  const dx = W / 2 - origin.y,
    dy = L / 2 - origin.x;
  const players = starts.map(({ id, x, y, team }) => ({
    id,
    team,
    x: y + dx,
    y: x + dy,
    vx: 0,
    vy: 0,
    A: playerAttrs(),
    radius: BODY / 2,
  }));
  const hits = [];
  const checkBounds = () => {
    if (players.some((p) => !(p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= L)))
      throw Error("Outside Cutting Lab pitch");
  };
  checkBounds();
  return {
    dt: labDt,
    read: () =>
      players.map(({ id, x, y, team, radius }) => ({
        id,
        x: y - dy,
        y: x - dx,
        team,
        radius,
      })),
    takePlants: () => [],
    takeHits: () => hits.splice(0),
    advance(orders, dt) {
      for (const { id, targetX, targetZ } of orders) {
        const p = players.find((q) => q.id === id);
        const a = runToward(
          p,
          p.A,
          { x: targetZ + dx, y: targetX + dy },
          p.A.vmax,
          { stop: true },
        );
        push(p, a, p.A, dt);
      }
      checkBounds();
      const collision = reviewContact(players);
      if (collision) hits.push({ a: collision.ids[0], b: collision.ids[1] });
      Game.prototype.separate.call({ players, holder: null });
    },
  };
}

export function labDefense(body, order, team) {
  return team === 1 ? labArrival(body, order) : null;
}
