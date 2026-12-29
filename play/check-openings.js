import { csvFormat, mean, max } from "d3";
import { passage } from "./recording.js";
import { replaySlice } from "./slice.js";
import { writeFileSync } from "node:fs";

const results = [];
for (const clip of [1, 2, 3, 4, 5]) {
  const frames = passage({ source: "2_" + clip, start: 0, velocities: true });
  for (const opening of ["rest", "projected", "approach"]) {
    const { states, contact, shifts } = replaySlice(
      frames,
      0,
      frames.length - 1,
      0,
      "history",
      undefined,
      undefined,
      opening,
    );
    const first = states.slice(0, 14),
      after = states.slice(14, -14);
    results.push({
      clip,
      opening,
      startPosition: mean(first, (p) => p.positionError),
      startVelocity: mean(first, (p) => p.velocityError),
      worstVelocity: max(first, (p) => p.velocityError),
      position: mean(after, (p) => p.positionError),
      motion: mean(after, (p) => p.motionError),
      contact: contact?.t,
      pair: contact?.ids.join("/"),
      shifts,
    });
  }
}
writeFileSync("reports/openings.csv", csvFormat(results) + "\n");
