import { cross } from "d3";
import { cutApproach } from "./motion.js";
import { lineup } from "./disc.js";
import { reviewContact } from "./run.js";
import { prepareRunner } from "./read-pass.js";
import { bodyOverlap } from "./disc-eyes.js";
import { cutOrder } from "./cut-orders.js";

// Screen alternate entrances of a close pair before trying all fourteen.
// A pair is discarded on first contact. Only the shared run can qualify.
function enter({ id, team, start, cuts, hz, faces, approachFace }, ticks, rate) {
  const [x, y, vx, vy] = start;
  const approach = cutApproach({ id, team, x, y, vx, vy, approachFace }, ticks);
  let athlete, rig;
  approach.preparation.onStride = (body) => {
    athlete = body;
    rig = prepareRunner(athlete, "coast");
    return rig.pose;
  };
  const field = lineup(approach, true);
  const dt = 1 / rate;
  return {
    ticks,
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
  if (
    pair.length !== 2 ||
    pair[0].id === pair[1].id ||
    ![120, 240].includes(rate) ||
    !pair.every((p) => p.hz === pair[0].hz && p.cuts.length === pair[0].cuts.length)
  )
    throw Error("Mismatched cut clocks");
  const runners = pair.map((p, i) => entrances[i].map((choice) => {
    try {
      const { ticks, faces } = faceOrders ? faceOrders(p, choice) : { ticks: choice };
      return { ...enter({ ...p, faces: faces ?? p.faces }, ticks, rate), choice };
    } catch (err) {
      if (!err.stanceFault) throw err;
      return { choice, blocked: true };
    }
  }));
  const last = (pair[0].cuts.length * rate) / pair[0].hz;
  const results = [];
  let live = cross(...runners);
  for (let tick = 0; tick <= last && live.length; tick++) {
    for (const r of new Set(live.flat())) {
      if (r.blocked) continue;
      r.before = r.current;
      try {
        r.blocked = !r.advance(tick);
      } catch (err) {
        if (!err.stanceFault) throw err;
        r.blocked = true;
      }
      r.current = r.read();
    }
    live = live.filter(([a, b]) => {
      if (a.blocked || b.blocked) {
        results.push({ approach: [a.choice, b.choice], through: tick / rate, status: "support" });
        return false;
      }
      const contact = reviewContact(
        [a.current, b.current],
        tick / rate,
        tick ? [a.before, b.before] : undefined,
      );
      const blocked = contact || bodyOverlap(a.surface(tick), b.surface(tick));
      if (!blocked && tick !== last) return true;
      results.push({
        approach: [a.choice, b.choice],
        through: tick / rate,
        status: contact ? "centre" : blocked ? "surface" : "clear",
      });
      return false;
    });
  }
  return results;
}
