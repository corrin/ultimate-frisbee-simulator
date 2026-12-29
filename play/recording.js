import { readFileSync } from "node:fs";
import Papa from "papaparse";

export function passage({ source, start, end, velocities = false }) {
  const { data, errors } = Papa.parse(
    readFileSync("data/" + source + ".csv", "utf8"),
    { header: true, dynamicTyping: true, skipEmptyLines: true },
  );
  if (errors.length) throw Error(JSON.stringify(errors[0]));
  return lineups(
    data,
    start,
    end ?? Math.max(...data.map((r) => r.frame)),
    velocities,
  );
}

export function lineups(data, start, end, velocities = false) {
  const frames = [];
  for (let f = start; f <= end; f++) {
    const rows = data.filter((r) => r.frame === f && r.class !== "disc");
    if (
      rows.length !== 14 ||
      new Set(rows.map((r) => r.id)).size !== 14 ||
      rows.some(
        (r) =>
          !Number.isInteger(r.id) ||
          r.id < 1 ||
          r.id > 14 ||
          !Number.isFinite(r.x) ||
          !Number.isFinite(r.y) ||
          !["offense", "defense"].includes(r.class),
      )
    )
      throw Error("Invalid lineup at " + f);
    if (velocities && rows.some((r) => ![r.vx, r.vy].every(Number.isFinite)))
      throw Error("Missing player velocity at " + f);
    const holders = rows.filter(
      (r) => String(r.holder).toLowerCase() === "true",
    );
    if (holders.length > 1) throw Error("Multiple holders at " + f);
    frames.push({
      t: (f - start) / 10,
      holder: holders[0]?.id,
      players: rows.map(({ id, x, y, vx, vy, class: side }) => ({
        id,
        x,
        y,
        ...(velocities ? { vx, vy } : {}),
        team: Number(side === "defense"),
      })),
    });
  }
  return frames;
}

export function canLead(frames, id) {
  return !frames.slice(0, -1).some((f) => f.holder === id);
}
