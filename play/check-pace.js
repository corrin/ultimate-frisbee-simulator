import { csvFormat, mean } from "d3";
import { writeFileSync } from "node:fs";
import { passage } from "./recording.js";
import { compareContact } from "./contact-order.js";
import { scoreReceptions, paceTrials } from "./contact-score.js";
const engines = ["disc", ...paceTrials.keys()];
import { plays } from "./trios.js";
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
