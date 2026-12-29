import { readFileSync, readdirSync } from "node:fs";
import Papa from "papaparse";
import { lineups } from "./recording.js";
import rejected from "../examples/ultimate-track-review.json" with { type: "json" };

const folder = "upstream/VTCS/data/input/UltimateTrack/";

export function scrimmage(clip, data) {
  // Some exports include a raw frame 0 in a different coordinate system.
  // Its contribution to the centred velocities continues through frame 3.
  const first = Math.min(...data.map((r) => r.frame));
  const end = Math.max(...data.map((r) => r.frame));
  if (
    ![0, 1].includes(first) ||
    !Number.isInteger(end) ||
    (first === 0 &&
      !data.some((r) => r.frame === 0 && r.class !== "disc" && r.x > 94))
  )
    throw Error("Review the scrimmage opening");
  const last = Object.hasOwn(rejected, clip) ? rejected[clip] - 1 : end;
  if (last < 1 || last > end) throw Error("Review the scrimmage boundary");
  const frames = lineups(data, 1, last, true, 15);
  const firstVector = first === 0 ? 4 : 1;
  const lastVector = last < end ? last - 2 : last;
  for (const [i, f] of frames.entries()) {
    if (i + 1 >= firstVector && i + 1 <= lastVector) continue;
    f.excludedVelocity =
      i + 1 < firstVector ? "image coordinates" : "disputed final positions";
    for (const p of f.players) {
      delete p.vx;
      delete p.vy;
    }
  }
  return {
    dataset: "UltimateTrack",
    clip,
    hz: 15,
    first: 1,
    firstVector,
    lastVector,
    frames,
  };
}

export function* scrimmages() {
  const files = readdirSync(folder)
    .filter((f) => f.endsWith(".csv"))
    .sort();
  if (files.length !== 64) throw Error("Expected 64 VTCS inputs");
  for (const file of files) {
    const { data, errors } = Papa.parse(readFileSync(folder + file, "utf8"), {
      header: true,
      dynamicTyping: true,
      skipEmptyLines: true,
    });
    if (errors.length) throw Error(errors[0].message);
    yield scrimmage(file.slice(0, -4), data);
  }
}
