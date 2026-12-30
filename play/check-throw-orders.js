import { writeFileSync } from "node:fs";
import { csvFormat, max, mean } from "d3";
import { Vector3 } from "three";
import registered from "../examples/registered.json" with { type: "json" };
import fits from "../reports/whole-play-fits.json" with { type: "json" };
import { fittedLaunch, releaseDetails, throwAtRelease } from "./throw-order.js";
import { observations, isolatedThrow } from "./throw-order.js";
import { comparison } from "./check-whole.js";

export function orderFlight(launch, evidence, hz) {
  const b = throwAtRelease(launch);
  let ticks = 0;
  const { ground, exposures } = isolatedThrow(launch, evidence, hz, (state) => {
    if (ticks++) b.step(1 / hz);
    for (const k of ["pos", "vel", "orient", "omega"])
      if (!b.state[k].equals(state[k]))
        throw Error("A second throw with the same order diverged");
  });
  const errors = exposures.filter((e) => e.miss != null);
  const { normal, ...details } = releaseDetails(launch);
  const [x, height, y] = launch.position;
  const expected = evidence.length;
  const seen = errors.length;
  const misses = (part) => max(errors.filter((s) => s.depth === part), (s) => s.miss);
  return {
    hz, ...details, x, y, height,
    up: new Vector3(...normal).y, repeatTicks: ticks, expected, seen, ground: ground ?? null,
    peak3D: misses(true), peakRay: misses(false),
    rms: Math.sqrt(mean(errors, (e) => e.miss ** 2)),
    worst: seen === expected ? max(errors, (e) => e.miss) : null,
  };
}

export function options() {
  const rows = [];
  for (const plan of registered) {
    const { clip, number: pass } = plan;
    const fit = fits.find((r) => r.clip === clip && r.number === pass);
    const evidence = observations(plan, comparison(plan).check);
    for (const [i, choice] of fit.attempts.entries()) {
      for (const hz of [120, 240]) {
        const row = { clip, pass, index: i, selected: i === fit.choice, seed: choice.seed,
          type: choice.style, status: choice.status, bound: choice.atBound, hz };
        if (choice.status === "airborne") {
          const launch = fittedLaunch(choice);
          const shared = orderFlight({ ...launch, position: plan.launch.position }, evidence, hz);
          Object.assign(row, orderFlight(launch, evidence, hz), {
            siteDistance: new Vector3(...launch.position).distanceTo(new Vector3(...plan.launch.position)),
            sharedSeen: shared.seen, sharedPeak: shared.worst,
          });
        }
        rows.push(row);
      }
    }
  }
  return rows;
}

if (import.meta.main) writeFileSync("reports/throw-orders.csv", csvFormat(options()) + "\n");
