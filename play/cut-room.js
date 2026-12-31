import { cross } from "d3";
import { Matrix4 } from "three";
import { cutApproach } from "./motion.js";
import { lineup } from "./disc.js";
import { reviewContact } from "./run.js";
import { prepareRunner } from "./read-pass.js";
import { bodyOverlap } from "./disc-eyes.js";
import { cutOrder } from "./cut-orders.js";

// Screen alternate entrances of a close pair before trying all fourteen.
// A pair is discarded on first contact. Only the shared run can qualify.
export function enterCut({ id, team, start, cuts, hz, faces, approachFace, force }, ticks, rate, layer) {
  const [x, y, vx, vy] = start;
  const approach = cutApproach({ id, team, x, y, vx, vy, approachFace }, ticks);
  let athlete, rig;
  approach.preparation.onStride = (body) => {
    athlete = body;
    rig = prepareRunner(athlete, "coast", force, layer);
    return rig.pose;
  };
  const field = lineup(approach, true);
  const dt = 1 / rate;
  return {
    ticks, rig,
    read: () => field.read()[0],
    surface: (tick) => rig.surface(tick),
    advance(tick) {
      if (tick) {
        const i = Math.floor((tick - 1) / (rate / hz));
        field.advance([cutOrder(athlete, cuts[i], faces?.[i])], dt);
        if (field.takeHits().length || field.takeCutExits().length ||
            field.takePlants().some((p) => p.shift > 0))
          return false;
        rig.pose(dt);
      }
      rig.rig.root.updateMatrixWorld(true);
      return true;
    },
  };
}

export function cutRoom(pair, entrances, rate = 120, faceOrders) {
  return screenPair(pair, entrances, rate, faceOrders, true);
}

// Screen individual run-ins using the posed endpoints. This shortlist
// still needs continuous checks against all thirteen players and the disc.
export function surfaceRoom(pair, entrances, rate, faceOrders, layer) {
  return screenPair(pair, entrances, rate, faceOrders, false, undefined, layer);
}

export function closestApproach(pair, entries, rate) {
  const entrances = [0, 1].map((i) => Array.from(new Set(entries.map((p) => p[i]))));
  return screenPair(pair, entrances, rate, null, false, entries);
}

function screenPair(pair, entrances, rate, faceOrders, circles, entries, layer) {
  if (
    pair.length !== 2 ||
    pair[0].id === pair[1].id ||
    ![120, 240].includes(rate) ||
    !pair.every((p) => p.hz === pair[0].hz && p.cuts.length === pair[0].cuts.length)
  )
    throw Error("Mismatched cut clocks");
  const runners = pair.map((p, i) => entrances[i].map((choice) => {
    try {
      const { ticks, faces, force } = faceOrders ? faceOrders(p, choice) : { ticks: choice };
      return { ...enterCut({ ...p, faces: faces ?? p.faces, force: force ?? p.force }, ticks, rate, layer), choice };
    } catch (err) {
      if (!err.stanceFault) throw err;
      return { choice, blocked: true };
    }
  }));
  const last = (pair[0].cuts.length * rate) / pair[0].hz;
  const results = [];
  const world = new Matrix4();
  const smallest = new Map();
  let live = entries
    ? entries.map((p) => p.map((n, i) => runners[i].find((r) => r.choice === n)))
    : cross(...runners);
  try {
    for (let tick = 0; tick <= last && live.length; tick++) {
      for (const r of new Set(live.flat())) {
        if (r.blocked) continue;
        r.before = r.current;
        try {
          r.blocked = !r.advance(tick);
          if (layer && !r.blocked)
            r.blocked = !!(r.rig.support(tick / rate) ?? r.rig.handConflict(tick, tick / rate, false, true, "bounds"));
        } catch (err) {
          if (!err.stanceFault) throw err;
          r.blocked = true;
        }
        r.current = r.read();
      }
      live = live.filter((attempt) => {
        const [a, b] = attempt;
        if (a.blocked || b.blocked) {
          results.push({ approach: [a.choice, b.choice], through: tick / rate, status: "support" });
          return false;
        }
        const contact = circles && reviewContact(
          [a.current, b.current],
          tick / rate,
          tick ? [a.before, b.before] : undefined,
        );
        const blocked = contact || bodyOverlap(a.surface(tick), b.surface(tick));
        if (entries && !blocked) {
          const limit = smallest.get(attempt)?.gap ?? Infinity;
          const other = b.surface(tick);
          other.geometry.boundsTree = other;
          const rival = {};
          const hit = a.surface(tick).closestPointToGeometry(other.geometry, world, {}, rival, 0, limit);
          if (hit && hit.distance < limit) {
            const across = rival.point.sub(hit.point);
            smallest.set(attempt, { gap: hit.distance, closest: tick / rate,
              dx: across.x, dy: across.z, rise: across.y });
          }
        }
        if (!blocked && tick !== last) return true;
        results.push({
          approach: [a.choice, b.choice],
          through: tick / rate,
          ...(entries && !blocked && smallest.get(attempt)),
          status: contact ? "centre" : blocked ? "surface" : "clear",
        });
        return false;
      });
    }
    return results;
  } finally {
    for (const actor of runners.flat()) actor.rig?.dispose();
  }
}
