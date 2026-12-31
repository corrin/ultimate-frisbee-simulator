import { writeFileSync } from "node:fs";
import { csvFormat } from "d3";
import starts from "../examples/airborne-openings.json" with { type: "json" };
import checks from "../examples/airborne-checks.json" with { type: "json" };
import { passage } from "./recording.js";
import { openPass, readPass } from "./read-pass.js";
import {
  airborneRequest,
  airForecast,
  airPlans,
  airReview,
  laterMarks,
} from "./airborne.js";

// These three starts exercise the default O9 replay, O6's left shin
// and D9's response to O10's incoming pass.
const receivers = process.argv[2] === "--receivers";
if (process.argv.length > (receivers ? 3 : 2)) throw Error("Use --receivers or run every airborne start");
const cases = new Set(["2/4/141/forehand/left", "5/2/66/forehand/left", "5/1/17/backhand/follow"]);
const runs = [],
  runners = [];
for (const start of starts) {
  const { clip, pass, frame } = start;
  const source = "2_" + clip;
  const request = airborneRequest(
    passage({ source, start: frame - 2, end: frame }),
  );
  const check = checks.find((c) => c.clip === clip && c.pass === pass);
  const duration = (check.tag - frame) / 10;
  let entry;
  for (const [flight, fit] of Object.entries(start.fits)) {
    const key = { clip, pass, frame, flight };
    if (!fit.disc) {
      runs.push({ ...key, status: fit.status });
      continue;
    }
    for (const hz of [120, 240]) {
      const dt = 1 / hz;
      const world = openPass(request, fit.disc);
      const stops = [];
      for (const policy of airPlans) {
        if (receivers && !cases.has([clip, pass, frame, flight, policy].join("/"))) continue;
        const trial = await readPass(world, { policy, dt, duration });
        const recording = passage({
          source,
          start: frame,
          end: check.tag,
          velocities: true,
        });
        const { metrics, runners: initial } = airReview(
          trial,
          recording,
          request,
          check.receiver,
        );
        const camera = airForecast(fit.disc, laterMarks(start, check), dt);
        runs.push({
          ...key,
          hz,
          policy,
          fitPx: fit.fitPx,
          bound: fit.bound,
          receiver: check.receiver,
          ...metrics,
          ...camera,
        });
        stops.push(metrics.status);
        const boundary = initial.map(({ nextStep, ...runner }) => runner);
        if (entry && JSON.stringify(entry) !== JSON.stringify(boundary))
          throw Error("Opening changed across UFA trials");
        if (!entry) {
          runners.push(
            ...boundary.map((player) => ({ clip, pass, frame, ...player })),
          );
          entry = boundary;
        }
      }
      if (stops.length) console.log(clip, pass, frame, flight, hz, ...stops);
    }
  }
}
if (receivers) {
  if (runs.length !== cases.size * 2 || runs.some((r) => !r.hz))
    throw Error("Missing receiver regression");
  writeFileSync("reports/airborne-receivers.csv", csvFormat(runs) + "\n");
} else {
  writeFileSync("reports/airborne-players.csv", csvFormat(runners) + "\n");
  writeFileSync("reports/airborne-slices.csv", csvFormat(runs) + "\n");
}
