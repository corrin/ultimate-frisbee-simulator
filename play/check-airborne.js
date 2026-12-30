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
      console.log(clip, pass, frame, flight, hz, ...stops);
    }
  }
}
writeFileSync("reports/airborne-players.csv", csvFormat(runners) + "\n");
writeFileSync("reports/airborne-slices.csv", csvFormat(runs) + "\n");
