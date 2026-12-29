import { writeFileSync } from "node:fs";
import { csvFormat } from "d3";
import openings from "../examples/clip5-airborne.json" with { type: "json" };
import { passage } from "./recording.js";
import { positionFrame } from "./approach-vector.js";
import { openPass, readPass } from "./read-pass.js";
import { reads, scoreRead } from "./read-score.js";

const source = "2_5";
const opening = positionFrame(passage({ source, start: 23, end: 25 }), 2);
const results = [];
for (const [type, disc] of Object.entries(openings)) {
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
        opening,
      );
      console.log(
        type,
        strategy,
        hz,
        metrics.path,
        metrics.gapError,
        metrics.d9FirstMove,
        metrics.d9Pursue,
        metrics.o10Views,
        metrics.o10Pursue,
      );
      results.push({ type, strategy, hz, ...metrics });
    }
  }
}
writeFileSync("reports/paired-read.csv", csvFormat(results) + "\n");
