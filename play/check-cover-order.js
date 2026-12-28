import { compareCover } from "./cover-order.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };
import { writeFileSync } from "node:fs";
import { groups, csvFormat, mean } from "d3";
const rows = compareCover(passage(play));
writeFileSync("reports/cover-order.csv", csvFormat(rows) + "\n");
for (const [name, cases] of groups(rows, (r) => r.name)) {
  console.log(name, cases[0]);
  console.log(
    "cover",
    ...["unstable", "contact", "shifts", "review"].map(
      (key) => cases.slice(1).filter((r) => r[key]).length,
    ),
    "changed",
    cases
      .filter((r) => r.reach !== r.reverse || r.time !== r.reverseTime)
      .map((r) => r.key),
  );
}
