import { readFileSync, writeFileSync } from "node:fs";
import { autoType, csvFormat, csvParse } from "d3";
import { fittedLaunch, openingFlight } from "./throw-order.js";
import { highPass } from "./sky.js";
import { watchRise } from "./check-sky.js";

const data = (file) => JSON.parse(readFileSync(file, "utf8"));
const [base] = data("examples/pace.json");
const jumps = csvParse(readFileSync("reports/reception-jump.csv", "utf8"), autoType);
const routes = data("reports/reception-routes.json");
const throws = data("reports/reception-paired.json");
const single = data("reports/reception-disc120-orders.json");

export function meeting({ source, model, jumpAt, flight = "paired", rim = 142 }, instructions) {
  const match = (r) => r.source === source && r.model === model && r.jumpAt === jumpAt;
  if (![120, 240].every((hz) => jumps.find((r) => match(r) && r.hz === hz)?.status === "clear"))
    throw Error("Incomplete or interrupted jump on this approach");
  const route = routes.find(match);
  const shots = flight === "paired" ? throws : single;
  const fit = shots.find((r) => r.source === source && r.segment === flight &&
    (flight !== "paired" || (r.through === 435 && r.rim === rim)));
  if (!route || fit?.choice == null || fit.launch !== base.releaseVideo ||
    fit.clip !== base.clip || fit.number !== base.number)
    throw Error("Inconsistent O12 launch and approach");
  const launch = fittedLaunch(fit.attempts[fit.choice]);
  const state = openingFlight({ launch });
  for (const key of ["position", "velocity", "orient", "omega"])
    if (state[key].some((v, i) => Math.abs(fit.flight[key][i] - v) > 1e-9))
      throw Error("O12's throw changed between fitting and rehearsal");
  return highPass({ ...base, launch }, "hips", route, instructions);
}

if (import.meta.main) {
  const cases = [], frames = [];
  for (const { source, model, jumpAt } of routes) {
    const match = (r) => r.source === source && r.model === model && r.jumpAt === jumpAt;
    if (jumps.some((r) => match(r) && r.status !== "clear")) continue;
    const throws = [{ flight: "paired", rim: 142 }];
    if (source === "lines" && model === "body7") {
      throws.push({ flight: "paired", rim: 165 }, { flight: "whole" }, { flight: "early" });
    }
    for (const shot of throws) {
      const request = { source, model, jumpAt, ...shot };
      const plan = meeting(request);
      for (const hz of [120, 240]) {
        const { summary, poses } = await watchRise(plan, hz, "hips");
        const trial = cases.length;
        cases.push({ trial, ...request, ...summary });
        for (const p of poses) if (p.t >= 1 || !p.tick) frames.push({ trial, ...p });
        console.log(trial, source, model, jumpAt, shot.flight, hz, summary.stop,
          summary.at, summary.endPlate, summary.intersection);
      }
    }
  }
  writeFileSync("reports/reception-play.csv", csvFormat(cases) + "\n");
  writeFileSync("reports/reception-motion.csv", csvFormat(frames) + "\n");
}
