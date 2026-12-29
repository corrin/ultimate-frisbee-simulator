import { range, mean, max } from "d3";
import { Vector3 } from "three";
import { FIXED_DT } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { measuredFlight } from "./observed-flight.js";
import { models } from "./flight-lab.js";

function point(xyz) {
  if (!Array.isArray(xyz) || xyz.length !== 3 || !xyz.every(Number.isFinite))
    throw Error("Missing field position");
  return new Vector3().fromArray(xyz);
}

// The launch estimate, model and sampling clock are independent of the scoring sites.
export function predictGame(
  { opening, samples, cutAt },
  model,
  start,
  end,
  dt,
) {
  if (!Object.hasOwn(models, model)) throw Error("Unknown flight model");
  const from = cutAt ?? start;
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(from) ||
    from < start ||
    from >= end ||
    !Number.isInteger(end) ||
    end <= start ||
    !Number.isFinite(dt) ||
    dt <= 0
  )
    throw Error("Invalid flight clock");
  const frames = range(from, end + 1);
  const live = model === "disc120" || model === "disc240";
  const path = live
    ? measuredFlight(
        opening,
        frames.map((f) => (f - from) * dt),
        model === "disc120" ? FIXED_DT : FIXED_DT / 2,
      ).samples.map((s) => s && s.slice(0, 3))
    : samples[model];
  if (
    !Array.isArray(path) ||
    path.length !== frames.length ||
    point(path[0]).distanceTo(point(opening.position)) > 1e-8
  )
    throw Error("Check the starting disc position and clock");
  let grounded = false;
  const predicted = frames.map((frame, i) => {
    const p = path[i];
    if (p === null) grounded = true;
    else if (grounded) throw Error("Flight resumed after ground contact");
    return { frame, pos: p === null ? undefined : point(p) };
  });
  return [
    ...range(start, from).map((frame) => ({ frame, pending: true })),
    ...predicted,
  ];
}

export function scoreGame(predicted, { frames, measured, start, cut, end }) {
  if (
    !frames.length ||
    measured.length !== frames.length ||
    !frames.every(
      (n, i) =>
        Number.isInteger(n) &&
        n >= start &&
        n <= end &&
        (!i || n > frames[i - 1]),
    ) ||
    frames[0] !== start ||
    !frames.includes(cut) ||
    cut >= end ||
    frames.at(-1) !== end ||
    predicted.length !== end - start + 1 ||
    !predicted.every(
      (s, i) => s.frame === i + start && (!s.pending || s.frame < cut),
    )
  )
    throw Error("Check the throw's fit and scoring windows");
  const sites = new Map(frames.map((n, i) => [n, { pos: point(measured[i]) }]));
  const rows = predicted.map(({ frame, pos, pending }) => {
    const obs = sites.get(frame);
    return {
      frame,
      pending,
      pos,
      obs,
      fit: frame <= cut,
      miss: pos && obs ? pos.distanceTo(obs.pos) : undefined,
      vertical: pos && obs ? pos.y - obs.pos.y : undefined,
    };
  });
  const scored = rows.filter((r) => r.obs && !r.fit);
  const complete = scored.every((r) => r.pos);
  return {
    rows,
    scored: scored.length,
    rms: complete ? Math.sqrt(mean(scored, (s) => s.miss ** 2)) : undefined,
    heightRMS: complete
      ? Math.sqrt(mean(scored, (s) => s.vertical ** 2))
      : undefined,
    worst: complete ? max(scored, (s) => s.miss) : undefined,
  };
}
