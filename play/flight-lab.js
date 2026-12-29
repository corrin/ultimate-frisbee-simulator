import { Vector3, Quaternion, MathUtils } from "three";
import { mean, max, range } from "d3";
import { FIXED_DT } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { measuredFlight } from "./observed-flight.js";

export const models = {
  disc120: "Game · 120 Hz",
  disc240: "Game · 240 Hz",
  TDisc: "TDisc · UltraStar",
  gravity: "No air",
};

function pose(row, positionOnly = false) {
  if (
    !Array.isArray(row) ||
    row.length !== (positionOnly ? 3 : 7) ||
    !row.every(Number.isFinite)
  )
    throw Error("Missing throw pose");
  if (positionOnly) return { pos: new Vector3().fromArray(row) };
  const rotation = new Quaternion().fromArray(row, 3);
  if (Math.abs(rotation.length() - 1) > 1e-6)
    throw Error("Invalid throw orientation");
  return {
    pos: new Vector3().fromArray(row),
    normal: new Vector3(0, 0, 1).applyQuaternion(rotation),
  };
}

// The recorded window ends at 2.02 s. Camera dropouts only affect scoring.
export function predictThrow({ start, opening, samples }, model) {
  const frames = range(start, 203);
  if (!Object.hasOwn(models, model)) throw Error("Unknown throw model");
  const live = model === "disc120" || model === "disc240";
  const flight = live
    ? measuredFlight(
        opening,
        frames.map((f) => (f - start) / 100),
        model === "disc120" ? FIXED_DT : FIXED_DT / 2,
      ).samples
    : samples[model];
  if (flight.length !== frames.length) throw Error("Incomplete flight");
  return frames.map((frame, i) => ({
    frame,
    ...pose(flight[i], model === "gravity"),
  }));
}

export function scoreThrow(
  predicted,
  { frames, measured, check197 },
  include197 = false,
) {
  if (
    frames.length !== 24 ||
    frames.length !== measured.length ||
    !frames.every((frame, i) => frame === (i < 20 ? 171 + i : 199 + i - 20))
  )
    throw Error("Expected all 24 measured throw poses");
  const reference = new Map(frames.map((f, i) => [f, pose(measured[i])]));
  if (include197) reference.set(197, pose(check197));
  const rows = predicted.map(({ frame, pos, normal }) => {
    const obs = reference.get(frame);
    if (!obs) return { frame, pos, normal };
    return {
      frame,
      pos,
      normal,
      obs,
      miss: pos.distanceTo(obs.pos),
      vertical: pos.y - obs.pos.y,
      tilt: normal && MathUtils.radToDeg(normal.angleTo(obs.normal)),
    };
  });
  const scored = rows.filter((s) => s.obs);
  const expected = [...reference.keys()].sort((a, b) => a - b);
  if (
    scored.length !== expected.length ||
    !scored.every((s, i) => s.frame === expected[i])
  )
    throw Error("Flight did not cover the measurement window");
  return {
    rows,
    rms: Math.sqrt(mean(scored, (s) => s.miss ** 2)),
    normalRMS: scored.every((s) => s.normal)
      ? Math.sqrt(mean(scored, (s) => s.tilt ** 2))
      : undefined,
    worst: max(scored, (s) => s.miss),
  };
}
