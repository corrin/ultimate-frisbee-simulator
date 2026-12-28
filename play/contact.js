import {
  CATCH_CONTACT_WINDOW,
  catchContactCall,
  obstructionOf,
  pickIsWorthCalling,
} from "../upstream/disc/src/sim/Rules.ts";

// Game.ts keeps CATCH_REACH private. policeCatch searches 1.5 times this radius.
export const CATCH_REACH = 0.82;

// The cover script gives D1 no matchup. Test each possible assignment
// independently without feeding one to the player or changing the path.
export function watchCover(motor, holder) {
  const defender = motor.get(1);
  const offense = motor.players.filter(
    (p) => p.team === motor.get(holder).team,
  );
  const watches = new Map(),
    candidates = new Set();
  return {
    candidates,
    sample() {
      if (
        !defender ||
        offense.includes(defender) ||
        !motor.isAvailable(defender)
      ) {
        watches.clear();
        return;
      }
      for (const target of offense) {
        if (target.id === holder) continue;
        const blocker = obstructionOf(defender, offense, holder, target.id);
        if (blocker !== 2) {
          watches.delete(target.id);
          continue;
        }
        const speed = Math.hypot(defender.vel.x, defender.vel.z);
        const gap = Math.hypot(
          defender.pos.x - target.pos.x,
          defender.pos.z - target.pos.z,
        );
        const start = watches.get(target.id);
        if (!start) watches.set(target.id, { speed, gap });
        else if (pickIsWorthCalling(start.speed - speed, gap - start.gap))
          candidates.add(target.id);
      }
    },
  };
}

// Game.policeCatch runs on failed catches. First reach alone can only
// test the receiving-foul conditions under a hypothetical incompletion.
export function catchScreen(players, disc, impacts, t, offense) {
  let receiver,
    gap = CATCH_REACH * 1.5;
  for (const p of players) {
    if (p.team !== offense) continue;
    const d = Math.hypot(p.x - disc.x, p.y - disc.y);
    if (d < gap) {
      receiver = p;
      gap = d;
    }
  }
  if (!receiver) return;
  let hit;
  for (const h of impacts) {
    if (h.a !== receiver.id && h.b !== receiver.id) continue;
    const other = h.a === receiver.id ? h.b : h.a;
    if (players.find((p) => p.id === other).team === offense) continue;
    if (hit && h.t - hit.t <= CATCH_CONTACT_WINDOW && hit.impact >= h.impact)
      continue;
    hit = { ...h, other };
  }
  if (!hit || t - hit.t > CATCH_CONTACT_WINDOW) return;
  return {
    receiver: receiver.id,
    defender: hit.other,
    impact: hit.impact,
    age: t - hit.t,
    hitTime: hit.t,
    ifIncomplete: catchContactCall(hit.impact, false, false)?.kind ?? null,
  };
}
