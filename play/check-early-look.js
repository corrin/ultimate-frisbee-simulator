import { readFileSync, writeFileSync } from "node:fs";
import { csvFormat, csvParse, autoType, mean } from "d3";
import openings from "../examples/early-openings.json" with { type: "json" };
import { passage } from "./recording.js";
import { positionFrame } from "./approach-vector.js";
import { openPass, readPass } from "./read-pass.js";
import { scoreRead } from "./read-score.js";
import { laterPairs, lookOptions, shoulderChecks } from "./early-look.js";

const marks = csvParse(
  readFileSync("reports/early-checks.csv", "utf8"),
  autoType,
);
const source = "2_5";
const scores = [];
for (const [key, launches] of Object.entries(openings)) {
  const frame = Number(key);
  const request = positionFrame(
    passage({ source, start: frame - 2, end: frame }),
    2,
  );
  const reference = passage({
    source,
    start: frame,
    end: 37,
    velocities: true,
  });
  for (const [flight, disc] of Object.entries(launches)) {
    for (const hz of [120, 240]) {
      if (!disc) {
        scores.push({ frame, flight, hz, status: "no launch" });
        continue;
      }
      const camera = laterPairs(disc, frame, 1 / hz, marks);
      for (const strategy of Object.keys(shoulderChecks)) {
        const trial = await readPass(openPass(request, disc), {
          ...lookOptions(strategy),
          dt: 1 / hz,
          duration: (37 - frame) / 10,
        });
        const { metrics, rows } = scoreRead(trial, reference, request);
        const actions = trial.decisions.filter((d) => d.id === 10);
        const views = actions.filter((d) => d.visual.disc);
        const status = trial.shift
          ? "shift"
          : trial.contact
            ? "contact"
            : trial.ground !== undefined
              ? "ground"
              : trial.touch
                ? "touch review"
                : "clear";
        scores.push({
          frame,
          flight,
          hz,
          strategy,
          status,
          ...camera,
          firstCheck: actions.find((d) =>
            ["left", "right"].includes(d.action.look),
          )?.delivered,
          firstReach: actions.find((d) => d.action.reach)?.delivered,
          firstSpan: views[0]?.visual.disc.span,
          lastSpan: views.at(-1)?.visual.disc.span,
          contactPair: trial.contact?.ids?.join(" "),
          possible: trial.touch?.ids.join(" "),
          o10Path: mean(
            rows.filter((d) => d.id === 10 && d.t > 0),
            (d) => d.positionError,
          ),
          ...metrics,
        });
      }
      console.log(frame, flight, hz, scores.length, camera.cameraRms);
    }
  }
}
writeFileSync("reports/early-look.csv", csvFormat(scores) + "\n");
