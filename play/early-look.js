import { mean } from "d3";
import { measuredFlight } from "./observed-flight.js";

export const shoulderChecks = {
  forward: "follow",
  left: "left",
  right: "right",
  firstLeft: "firstLeft",
  firstRight: "firstRight",
};

export function lookOptions(strategy) {
  if (!Object.hasOwn(shoulderChecks, strategy)) throw Error("Unknown glance");
  return {
    policy: "left",
    variation: { id: 10, policy: shoulderChecks[strategy] },
  };
}

export function laterPairs(disc, frame, dt, marks) {
  const times = marks.map((s) => s.t - (frame - 14) / 10);
  if (
    marks.length !== 27 ||
    marks.some(
      (s, i) =>
        s.video !== 298 + i ||
        !(times[i] > 0 && [s.x, s.y, s.height].every(Number.isFinite)),
    )
  )
    throw Error("Incomplete late pass comparison");
  const { samples, ground } = measuredFlight(disc, times, dt);
  if (ground !== null) return { cameraGround: ground };
  const miss = samples.map(([x, h, y], i) => {
    const s = marks[i];
    return Math.hypot(x - s.x, y - s.y, h - s.height);
  });
  return {
    cameraRms: Math.sqrt(mean(miss, (d) => d * d)),
    cameraEnd: miss.at(-1),
  };
}
