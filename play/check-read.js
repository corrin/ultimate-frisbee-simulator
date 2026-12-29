import { writeFileSync } from "node:fs";
import { csvFormat } from "d3";
import { inFlightStarts } from "./read-opening.js";
import { passage } from "./recording.js";
import { openPass, readPass } from "./read-pass.js";
import { reads, scoreRead } from "./read-score.js";

const source = "2_5";
const opening = passage({ source, start: 25, end: 25, velocities: true })[0];
const results = [];
for (const [type, disc] of Object.entries(inFlightStarts())) {
  for (const [strategy, { policy, variation }] of Object.entries(reads)) {
    for (const hz of [120, 240]) {
      const result = await readPass(openPass(opening, disc), {
        policy,
        variation,
        dt: 1 / hz,
      });
      const { metrics } = scoreRead(
        result,
        passage({ source, start: 25, end: 37, velocities: true }),
      );
      console.log(
        type,
        strategy,
        hz,
        metrics.path,
        metrics.gapError,
        metrics.o10Views,
        metrics.o10Pursue,
      );
      results.push({ type, strategy, hz, ...metrics });
    }
  }
}
writeFileSync("reports/read-pass.csv", csvFormat(results) + "\n");
