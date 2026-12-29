import { readFileSync } from "node:fs";
import { FIXED_DT } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { measuredFlight } from "./observed-flight.js";

const { times, ...opening } = JSON.parse(readFileSync(0, "utf8"));
const results = [FIXED_DT, FIXED_DT / 2].map((dt) =>
  measuredFlight(opening, times, dt),
);
console.log(JSON.stringify(results));
