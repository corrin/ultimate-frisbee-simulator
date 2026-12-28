import { readFileSync } from "node:fs";
import Papa from "papaparse";

export function passage({ source, start, end }) {
  const { data, errors } = Papa.parse(
    readFileSync("data/" + source + ".csv", "utf8"),
    { header: true, dynamicTyping: true, skipEmptyLines: true },
  );
  if (errors.length) throw Error(JSON.stringify(errors[0]));
  const frames = [];
  for (let f = start; f <= end; f++) {
    const rows = data.filter((r) => r.frame === f && r.class !== "disc");
    if (rows.length !== 14) throw Error("Incomplete lineup at " + f);
    frames.push({
      t: (f - start) / 10,
      holder: rows.find((r) => String(r.holder).toLowerCase() === "true")?.id,
      players: rows.map(({ id, x, y, class: side }) => ({
        id,
        x,
        y,
        team: Number(side === "defense"),
      })),
    });
  }
  return frames;
}
