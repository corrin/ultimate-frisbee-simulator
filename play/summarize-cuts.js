import { readFileSync, writeFileSync } from "node:fs";
import { autoType, csvFormat, csvParse, groups, mean } from "d3";
const trials = csvParse(
  readFileSync("reports/held-cuts.csv", "utf8"),
  autoType,
);
const output = [];
for (const [band, cases] of groups(trials, (r) => r.band)) {
  for (const [model, rows] of groups(cases, (r) => r.model)) {
    const summary = (sample, match) => ({
      sport: sample[0].sport,
      model,
      band,
      match,
      n: sample.length,
      passed: sample.filter((r) => r.pass).length,
      falls: sample.filter((r) => r.fallen).length,
      contacts: sample.filter((r) => r.contact).length,
      jumps: sample.filter((r) => r.jump).length,
    });
    const metrics = ["p95", "separation", "angleError", "brakingResidual"];
    const matches = groups(rows, (r) => r.match).map(([match, sample]) => {
      const row = summary(sample, match);
      for (const key of metrics) row[key] = mean(sample, (r) => r[key]);
      return row;
    });
    const overall = summary(rows, "equal match mean");
    for (const key of metrics) overall[key] = mean(matches, (r) => r[key]);
    output.push(...matches, overall);
  }
}
writeFileSync("reports/held-summary.csv", csvFormat(output) + "\n");
