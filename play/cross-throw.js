import { max, range } from "d3";
import { Raycaster, Vector2, Vector3 } from "three";
import view from "../examples/cross-view.json" with { type: "json" };
import offline from "../examples/cross-tdisc.json" with { type: "json" };
import tdisc from "../reports/cross-TDisc-orders.json" with { type: "json" };
import game from "../reports/cross-disc120-orders.json" with { type: "json" };
import { fieldLens, fieldPixels } from "./field-view.js";
import { measuredFlight } from "./observed-flight.js";
import { fittedLaunch, openingFlight } from "./throw-order.js";

export const sides = ["left", "right"];

export function crossingOrder(method, early, source = "disc120") {
  const trials = source === "disc120" ? game : tdisc;
  const fit = trials.find((row) => row.model === source && row.method === method && row.early === early);
  if (!fit || fit.choice === null || fit.clip !== 1 || fit.number !== 5)
    throw Error("No cross-field release for that comparison");
  return { method, early, source, launch: fittedLaunch(fit.attempts[fit.choice]), through: fit.through };
}

function sight(camera, spot, plate) {
  const [w, h] = view.left.size;
  const ray = new Raycaster();
  ray.setFromCamera(new Vector2((spot[0] + 0.5) * 2 / w - 1, 1 - (spot[1] + 0.5) * 2 / h), camera);
  return ray.ray.distanceToPoint(plate);
}

// Offline trajectories are valid only for the exact initial state and exposure clock.
function labFlight({ method, early, source }, flight, clock) {
  const row = offline.passes.find((p) => p.method === method && p.early === early && p.source === source);
  if (!row || Object.entries(row.flight).some(([key, values]) =>
      values.some((n, i) => !(Math.abs(flight[key][i] - n) <= 1e-12))) ||
      row.samples.length !== clock.length || offline.clock.length !== clock.length ||
      clock.some((t, i) => t !== offline.clock[i] || (row.samples[i] === null) !== (row.ground != null && t >= row.ground)))
    throw Error("Missing TDisc run for this release");
  return row;
}

export function crossingReplay(plan, hz) {
  const cameras = Object.fromEntries(sides.map((key) => [key, fieldLens(view[key])]));
  const last = max(Object.keys(view.right.disc), Number);
  const start = view.release;
  const shutters = range(0, 2 * (last - start) + 1).filter((i) =>
    !(i % 2) || view.left.disc[2 * start + i + view.offset]);
  const clock = shutters.map((i) => i * view.tick);
  const initial = openingFlight(plan);
  const { samples, ground } = hz === "TDisc" ? labFlight(plan, initial, clock) :
    measuredFlight(initial, clock, 1 / hz);
  const rows = shutters.map((i, index) => {
    const shot = samples[index]?.slice(0, 3) ?? null;
    const plate = shot && new Vector3(...shot);
    const site = view.paired[i];
    const earlier = view.earlier[i];
    const row = { i, time: clock[index], shot, site, earlier, fit: i <= plan.through };
    if (site && earlier) row.shift = new Vector3(...site).distanceTo(new Vector3(...earlier));
    if (site && plate) row.space = plate.distanceTo(new Vector3(...site));
    for (const key of sides) {
      if (key === "right" && i % 2) continue;
      const frame = key === "left" ? 2 * start + i + view.offset : start + i / 2;
      const spot = view[key].disc[frame];
      if (spot && plate) row[key] = sight(cameras[key], spot, plate);
      row[key + "Camera"] = {
        frame, spot, game: shot && fieldPixels(cameras[key], shot),
      };
    }
    if (Boolean(site) !== Boolean(row.leftCamera.spot && row.rightCamera?.spot))
      throw Error("Inconsistent stereo shutter");
    return row;
  });
  return { rows, ground, cameras, frames: rows.filter((r) => !(r.i % 2)) };
}

export function crossingPeaks(replay, fit) {
  const part = replay.rows.filter((r) => r.fit === fit);
  if (!part.length) return;
  if (part.some((r) => !r.shot)) return { ground: replay.ground };
  return Object.fromEntries([...sides, "space"].map((k) => [k, max(part, (r) => r[k])]));
}
