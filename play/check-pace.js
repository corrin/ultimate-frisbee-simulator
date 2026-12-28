import { autoType, csvParse, csvFormat, mean } from "d3";
import { readFileSync, writeFileSync } from "node:fs";
import { passage } from "./recording.js";
import { compareContact } from "./contact-order.js";
import { scoreReceptions, paceTrials } from "./contact-score.js";
const engines = ["disc", ...paceTrials.keys()];
const plays = csvParse(
  readFileSync("reports/contact-order.csv", "utf8"),
  autoType,
).filter(
  (r) =>
    r.engine === "disc" &&
    r.registration === [r.id, r.defense, r.third].join("-"),
);
if (plays.length !== 22) throw Error("Incomplete reception corpus");
export const rows = plays.flatMap(({ clip, frame, third, tracking }) => {
  const source = passage({
    source: "2_" + clip,
    start: frame - 23,
    end: frame,
  });
  return compareContact(source, third, engines).map((r) => ({
    clip,
    frame,
    tracking,
    ...r,
  }));
});
export const scores = engines
  .slice(1)
  .flatMap((name) => scoreReceptions(rows, name));
if (import.meta.main) {
  writeFileSync("reports/pace.csv", csvFormat(scores) + "\n");
  console.table(
    engines.map((engine) => {
      const data = rows.filter(
        (r) =>
          r.engine === engine &&
          r.registration === [r.id, r.defense, r.third].join("-"),
      );
      const o = data.find((r) => r.clip === 1 && r.frame === 113);
      return {
        engine,
        pair: mean(data, (r) => r.gapP95),
        nearest: mean(data, (r) => r.nearestP95),
        misses: data.filter((r) => r.entry == null).length,
        contacts: data.filter((r) => r.contact != null).length,
        shifts: data.filter((r) => r.shifts).length,
        entry: o.entry,
        gap: o.gap,
        contact: o.contact,
      };
    }),
  );
}
