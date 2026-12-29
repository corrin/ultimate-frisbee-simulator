import { writeFileSync } from "node:fs";
import { csvFormat } from "d3";
import openings from "../examples/clip5-airborne.json" with { type: "json" };
import { positionFrame } from "./approach-vector.js";
import { passage } from "./recording.js";
import { openPass, readPass } from "./read-pass.js";
import { jumpOptions, reviewJump } from "./receiver-jump.js";

const source = "2_5";
const request = positionFrame(passage({ source, start: 23, end: 25 }), 2);
const reference = passage({ source, start: 25, end: 37, velocities: true });
const rows = [];
for (const flight of ["forehand", "backhand"]) {
  for (const at of [0.8, null, 0.7, 0.9]) {
    for (const shoulder of ["firstRight", "left"]) {
      for (const hz of [120, 240]) {
        const trial = await readPass(
          openPass(request, openings[flight]),
          jumpOptions(shoulder, at, hz),
        );
        const row = reviewJump(trial, request, reference);
        rows.push({ flight, shoulder, hz, jumpAt: at, ...row });
        console.log(
          rows.length,
          flight,
          at,
          shoulder,
          hz,
          row.takeoff,
          row.land,
          row.airChange,
          row.contact,
          row.shift,
          row.possibleTouch,
          row.minWrist,
        );
      }
    }
  }
}
writeFileSync("reports/receiver-jump.csv", csvFormat(rows) + "\n");
