import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { FIXED_DT } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { measuredFlight } from "./observed-flight.js";

if (process.argv.includes("--passes")) {
  for await (const line of createInterface({ input: process.stdin })) {
    const { times, half, ...opening } = JSON.parse(line);
    console.log(JSON.stringify(measuredFlight(opening, times, half ? FIXED_DT / 2 : FIXED_DT)));
  }
} else {
  const { times, ...opening } = JSON.parse(readFileSync(0, "utf8"));
  const results = [FIXED_DT, FIXED_DT / 2].map((dt) =>
    measuredFlight(opening, times, dt),
  );
  console.log(JSON.stringify(results));
}
