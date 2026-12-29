import { autoType, csvFormat, csvParse } from "d3";
import { readFileSync, writeFileSync } from "node:fs";
import { approaches } from "./check-o6.js";
import { passage } from "./recording.js";

export function stableLead({ clip, frame, holder }) {
  const frames = passage({ source: "2_" + clip, start: 0, end: frame - 18 });
  if (frames.at(-1).holder !== holder) throw Error("Unexpected pivot");
  const first = frames.findLastIndex((f) => f.holder !== holder) + 1;
  return frames.length - 1 - first;
}

export function continuous(key, flags) {
  const { clip, frame, id } = key;
  const limit = stableLead(key);
  if (limit <= 15)
    return [{ clip, frame, id, limit, excluded: "no earlier stable start" }];
  const focus = (clip === 3 && frame === 287) || (clip === 5 && frame === 71);
  const starts = focus
    ? Array.from({ length: limit - 14 }, (_, i) => 15 + i)
    : [15, limit];
  const rows = [];
  for (const lead of starts)
    for (const traffic of focus ? ["solo", "team"] : ["team"])
      for (const orderFrames of lead === 15 ? [15] : [15, lead]) {
        const runs = approaches(key, flags, lead, traffic, orderFrames);
        for (const r of runs) {
          if (r.excluded) throw Error("Lead outside stable possession");
          rows.push({
            ...r,
            limit,
            orderFrames,
            initialOverlap:
              r.contact != null && Math.round(r.contact * 120) === -12 * lead,
          });
        }
      }
  return rows;
}

if (import.meta.main) {
  const read = (name) =>
    csvParse(readFileSync("reports/" + name + ".csv", "utf8"), autoType);
  const flags = read("ufa-flags");
  const rows = read("roster")
    .filter((r) => r.variant === "direct")
    .flatMap((r) => continuous(r, flags));
  writeFileSync("reports/continuous.csv", csvFormat(rows) + "\n");
}
