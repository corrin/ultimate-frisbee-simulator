import { autoType, csvFormat, csvParse } from "d3";
import { readFileSync, writeFileSync } from "node:fs";
import { derive, Locomotion } from "../upstream/disc/src/sim/Locomotion.ts";
import { stableLead } from "./check-continuous.js";
import { approaches } from "./check-o6.js";

export function compareSpeed(key, flags, lead, traffic, orderFrames = lead) {
  const player = new Locomotion().create({ id: key.id });
  const cap = (mode) => derive(player.attr, player.stamina, 0, mode).modeCap;
  const trial = (mode) =>
    approaches(key, flags, lead, traffic, orderFrames, mode);
  const control = trial("run");
  const candidate = trial("sprint");
  return control.map((r, i) => {
    const s = candidate[i];
    if (
      r.excluded ||
      s.excluded ||
      ["mode", "bend", "braking", "requested", "targetX", "targetZ"].some(
        (k) => r[k] !== s[k],
      )
    )
      throw Error("Mismatched approach inputs");
    const { leadMode, ...row } = r;
    return {
      ...row,
      orderFrames,
      runCap: cap("run"),
      sprintCap: cap("sprint"),
      sprintBoundarySpeed: s.boundarySpeed,
      sprintSpeed: s.speed,
      sprintHeading: s.heading,
      sprintInitialError: s.initialError,
      sprintP95: s.p95,
      sprintClosest: s.closest,
      sprintEntry: s.entry,
      sprintGapError: s.gapError,
      sprintContact: s.contact,
      sprintFirst: s.first,
      sprintShifts: s.shifts,
    };
  });
}

if (import.meta.main) {
  const read = (name) =>
    csvParse(readFileSync("reports/" + name + ".csv", "utf8"), autoType);
  const flags = read("ufa-flags");
  const rows = [];
  for (const key of read("roster").filter((r) => r.variant === "direct")) {
    const { clip, frame, id } = key;
    const limit = stableLead(key);
    if (limit < 5) {
      rows.push({ clip, frame, id, limit, excluded: "short stable pivot" });
      continue;
    }
    const focus = (clip === 3 && frame === 287) || (clip === 5 && frame === 71);
    const starts = new Set([5, Math.min(15, limit), limit]);
    if (focus) for (let n = 13; n <= limit; n++) starts.add(n);
    for (const lead of [...starts].sort((a, b) => a - b))
      for (const traffic of focus ? ["solo", "team"] : ["team"])
        for (const window of lead > 15 ? [15, lead] : [lead])
          rows.push(
            ...compareSpeed(key, flags, lead, traffic, window).map((r) => ({
              ...r,
              limit,
            })),
          );
  }
  writeFileSync("reports/lead-speed.csv", csvFormat(rows) + "\n");
}
