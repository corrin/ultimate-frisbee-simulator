import { csvFormat, greatest, least, range } from "d3";
import { Vector2 } from "three";
import { writeFileSync } from "node:fs";
import { lineup } from "./disc.js";
import { derive } from "../upstream/disc/src/sim/Locomotion.ts";
import { playerAttrs } from "../upstream/ultimate-sim/src/game/rules.js";
import { comparison } from "./check-whole.js";
import { target } from "./whole-score.js";
import plans from "../examples/whole-play.json" with { type: "json" };

// Running a cut through three samples needs a change of velocity. For
// sample spacing h the second difference has norm <= A h². Shifting each
// tracked centre by up to e can reduce that norm by at most 4e.
function turns(points) {
  return range(1, Math.ceil(points.length / 2)).flatMap((k) =>
    range(k, points.length - k).map((i) => {
      const h = k / 10;
      const bend = new Vector2().add(points[i-k]).add(points[i+k])
        .addScaledVector(points[i], -2);
      const delta = bend.length();
      return {
        i, h, delta,
        need: Math.max(0, delta - 4 * target) / h ** 2,
        errorAtFive: Math.max(0, delta - 5 * h ** 2) / 4,
        // A coordinate rounded to the nearest cm contributes up to
        // half a cm, twice that for the middle observation.
        rounding: Math.hypot(Math.max(0, Math.abs(bend.x) - 0.02),
          Math.max(0, Math.abs(bend.y) - 0.02)) / h ** 2,
      };
    }),
  );
}

// Average velocities over equal intervals obey the same acceleration
// bound as instantaneous velocities. Each 100 ms vector is allowed its
// own 0.5 m/s miss. Use every pair of intervals, including adjacent ones.
export function intervalLimits(points, attr) {
  const { accelMax, brakeMax, gripMax } = derive(attr, 100, 0, "sprint");
  const sprint = Math.max(accelMax, brakeMax, gripMax);
  const lab = playerAttrs().aGrip;
  const velocity = points.slice(1).map((q, i) => new Vector2()
    .subVectors(q, points[i]).multiplyScalar(10));
  const pairs = velocity.flatMap((a, i) => range(i + 1, velocity.length).map((j) => {
    const diff = velocity[j].clone().sub(a);
    const dt = (j - i) / 10;
    const delta = diff.length();
    // Four contributions of 0.005 m to the difference of displacements.
    const rounded = Math.hypot(Math.max(0, Math.abs(diff.x) - 0.2),
      Math.max(0, Math.abs(diff.y) - 0.2));
    const need = (change) => Math.max(0, change - 2 * 0.5) / dt;
    const miss = (limit, change = delta) => Math.max(0, change - limit * dt) / 2;
    return {
      i, j, delta, need: need(delta), roundedNeed: need(rounded),
      atFive: miss(5), atSprint: miss(sprint), roundedSprint: miss(sprint, rounded),
      atLab: miss(lab),
    };
  }));
  const peak = (key) => greatest(pairs, (r) => r[key])[key];
  const severe = greatest(pairs, (r) => r.need);
  return {
    earlier: severe.i, later: severe.j, change: severe.delta,
    requiredAcceleration: severe.need, roundedAcceleration: peak("roundedNeed"),
    speedErrorAtFive: peak("atFive"),
    sprint, speedErrorAtSprint: peak("atSprint"), roundedErrorAtSprint: peak("roundedSprint"),
    lab, speedErrorAtLab: peak("atLab"),
  };
}

export function trackLimits(plan, track) {
  const { clip, number: pass, frame } = plan;
  const bodies = lineup({ players: track[0].players }).catchBodies();
  const radius = (id) => bodies.find((p) => p.id === id).radius;
  const positions = (id) => track.map((f) => f.players.find((p) => p.id === id));
  return bodies.map(({ id, attr }) => {
    const points = positions(id);
    const changes = turns(points);
    const sharpest = greatest(changes, (p) => p.need);
    const nearest = least(track.flatMap(({ players }, i) =>
      players.filter((q) => q.id !== id).map((q) => ({
        i, other: q.id, gap: new Vector2(q.x, q.y).distanceTo(points[i]),
        required: radius(id) + radius(q.id),
      }))), (q) => q.gap - q.required);
    const atFive = greatest(changes, (p) => p.errorAtFive);
    const { earlier, later, ...intervals } = intervalLimits(points, attr);
    return {
      clip, pass, id, frame: frame + sharpest.i, step: sharpest.h,
      firstInterval: frame + earlier, secondInterval: frame + later, ...intervals,
      bend: sharpest.delta, minimumAcceleration: sharpest.need,
      minimumErrorAtFive: atFive.errorAtFive, frameAtFive: frame + atFive.i,
      stepAtFive: atFive.h,
      peakAccelerationAfterRounding: greatest(changes, (p) => p.rounding).rounding,
      neighbour: nearest.other, closestFrame: frame + nearest.i,
      gap: nearest.gap, required: nearest.required,
      minimumPairError: Math.max(0, (nearest.required - nearest.gap) / 2),
    };
  });
}

if (import.meta.main) {
  const records = plans.flatMap((p) => trackLimits(p, comparison(p).track));
  writeFileSync("reports/whole-tracks.csv", csvFormat(records) + "\n");
}
