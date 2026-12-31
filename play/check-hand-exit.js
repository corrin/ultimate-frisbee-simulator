import { writeFileSync } from "node:fs";
import { cross, csvFormat, max, range } from "d3";
import { Quaternion, Vector3, Vector4 } from "three";
import pivot from "../examples/pivot-approach.json" with { type: "json" };
import cameras from "../examples/pass-cameras.json" with { type: "json" };
import { comparison } from "./check-whole.js";
import { pivotFits, pivotReview } from "./check-pivot-throws.js";
import { observations, throwGoal } from "./check-windup.js";
import { measuredFlight } from "./observed-flight.js";

// A measured interval of the mounted Ultimate disc supplies the entire
// airborne state. Rotation is relative to the mount, spin about local +Z.
// Use the short rotation since q and -q describe the same plate.
export function handExit(previous, frame) {
  if (frame.blocked || previous.blocked || previous.gripFault || frame.gripFault)
    throw Error("Missing supported interval at release");
  return mountedInterval(previous, frame);
}

// A grip that cuts through the palm can only supply a diagnostic velocity.
// The release gate checks both ends for hand intersection.
export function mountedInterval(previous, frame) {
  const seconds = frame.t - previous.t;
  if (!previous.held || previous.held !== frame.held || frame.supportIssue || previous.supportIssue ||
      !(seconds > 0 && seconds <= 1 / 120 + 1e-10))
    throw Error("Missing supported interval at release");
  const orient = new Quaternion().fromArray(frame.mount);
  const delta = new Quaternion().fromArray(previous.mount).invert().multiply(orient).normalize();
  const axis = new Vector4().setAxisAngleFromQuaternion(delta);
  const omega = new Vector3(axis.x, axis.y, axis.z)
    .multiplyScalar((axis.w > Math.PI ? axis.w - 2 * Math.PI : axis.w) / seconds);
  const velocity = new Vector3().fromArray(frame.disc)
    .sub(new Vector3().fromArray(previous.disc)).divideScalar(seconds);
  const normal = new Vector3(0, 0, 1).applyQuaternion(orient);
  if (normal.distanceTo(new Vector3().fromArray(frame.normal)) > 1e-6)
    throw Error("The held normal differs from the mount");
  return {
    position: frame.disc, orient: frame.mount, velocity: velocity.toArray(), omega: omega.toArray(),
  };
}

export function swingTimes(plan, hz) {
  const film = cameras.find((c) => c.clip === plan.clip).passes[plan.number - 1];
  const shot = (n) => (n - film.release[1]) * 1001 / 30000;
  return range(Math.ceil(shot(film.release[0]) * hz),
    1 + Math.floor(shot(film.release.at(-1)) * hz));
}

export function checkHand(launch, evidence, offset, hz) {
  const { samples, ground } = measuredFlight(launch, evidence.map((e) => e.t - offset), 1 / hz);
  const misses = samples.flatMap((sample, i) => {
    if (!sample) return [];
    const pos = new Vector3().fromArray(sample);
    const { depth, target } = evidence[i];
    return [depth ? pos.distanceTo(target) : target.distanceToPoint(pos)];
  });
  return {
    expected: evidence.length, seen: misses.length, ground,
    first: misses[0], peak: max(misses), last: misses[evidence.length - 1],
  };
}

if (import.meta.main) {
  const rows = [];
  const evidence = observations(pivot, comparison(pivot).check);
  for (const fit of pivotFits(pivot)) {
    const review = pivotReview(pivot, fit);
    const { goal } = throwGoal(fit);
    for (const hz of [120, 240]) {
      const ticks = swingTimes(pivot, hz);
      const middle = pivot.lead * hz / 10;
      for (const [faceTurn, tilt] of cross(range(-180, 180, 22.5), [-1, -0.5, 0, 0.5, 1])) {
        const { run } = await review(hz, faceTurn, tilt, true, { follow: ticks.at(-1) });
        for (const delay of ticks) {
          const i = middle + delay;
          const stamp = { clip: pivot.clip, pass: pivot.number, hz, type: fit.style, faceTurn, tilt, delay };
          const frame = run.history[i];
          if (!frame || frame.supportIssue || (run.shift && run.shift.t <= frame.t)) {
            rows.push({ ...stamp, blocked: frame?.blocked ?? "Unavailable" });
            continue;
          }
          const state = mountedInterval(run.history[i - 1], frame);
          const velocity = new Vector3().fromArray(state.velocity);
          const [x, height, y] = frame.disc;
          const [nx, up, ny] = frame.normal;
          rows.push({
            ...stamp, blocked: null, gripReview: frame.gripFault?.kind, x, y, height, nx, ny, up,
            vx: velocity.x, vy: velocity.z, vertical: velocity.y,
            speed: velocity.length(), spin: state.omega[2],
            tumble: Math.hypot(...state.omega.slice(0, 2)),
            commandGap: velocity.distanceTo(goal.vel),
            ...checkHand(state, evidence, delay / hz, hz),
          });
        }
      }
      console.log(fit.style, hz, rows.length);
    }
  }
  writeFileSync("reports/pivot-exit.csv", csvFormat(rows) + "\n");
}
