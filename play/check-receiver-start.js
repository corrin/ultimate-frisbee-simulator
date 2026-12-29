import { readFileSync, writeFileSync } from "node:fs";
import { autoType, csvFormat, csvParse, group, mean } from "d3";
import flights from "../examples/clip5-airborne.json" with { type: "json" };
import cameras from "../examples/o10-starts.json" with { type: "json" };
import { passage } from "./recording.js";
import { openPass, readPass } from "./read-pass.js";
import { scoreRead } from "./read-score.js";
import { o10Start, approaches, throughApproach } from "./receiver-start.js";

const prefix = passage({ source: "2_5", start: 21, end: 25 });
const reference = passage({
  source: "2_5",
  start: 25,
  end: 37,
  velocities: true,
});
const measurements = csvParse(
  readFileSync("reports/receiver-shadow.csv", "utf8"),
  (row) => ({ ...autoType(row), clear: row.clear === "True" }),
);
const targets = group(
  measurements.filter((s) => s.id === 10 && s.clear && s.video >= 297),
  (s) => s.camera,
);
const scores = [];
for (const method of Object.keys(approaches)) {
  const views =
    method === "positions" || method === "trackLine"
      ? ["fixed"]
      : Object.keys(cameras);
  for (const view of views) {
    const request = o10Start(prefix, method, view);
    const issued = request.players.find((p) => p.id === 10);
    for (const flight of ["forehand", "backhand"]) {
      for (const policy of ["coast", "left"]) {
        for (const hz of [120, 240]) {
          const trial = await readPass(openPass(request, flights[flight]), {
            policy,
            dt: 1 / hz,
          });
          const { metrics } = scoreRead(trial, reference, request);
          const start = trial.history[0].players.find((p) => p.id === 10);
          const velocityMiss = Math.hypot(
            start.vx - issued.vx,
            start.vy - issued.vy,
          );
          const clear = trial.history.filter(
            (f) => f.t < (trial.contact?.t ?? trial.shift?.t ?? Infinity),
          );
          const O10 =
            clear.length === trial.history.length &&
            clear.at(-1).t === reference.at(-1).t
              ? clear.at(-1).players.find((p) => p.id === 10)
              : undefined;
          const same = throughApproach(clear, targets.get(view)).slice(1);
          const primary = throughApproach(clear, targets.get("fixed")).slice(1);
          scores.push({
            method,
            view,
            flight,
            policy,
            hz,
            requestedX: issued.x,
            requestedY: issued.y,
            requestedVx: issued.vx,
            requestedVy: issued.vy,
            vx: start.vx,
            vy: start.vy,
            velocityMiss,
            clearFrames: primary.length,
            headGap: mean(primary, (d) => d.headGap),
            displacementGap: mean(primary, (d) => d.displacementGap),
            headSameView: mean(same, (d) => d.headGap),
            displacementSameView: mean(same, (d) => d.displacementGap),
            trackGap: mean(primary, (d) => d.trackGap),
            endX: O10?.x,
            endY: O10?.y,
            ...metrics,
          });
        }
      }
    }
    console.log(method, view, scores.length);
  }
}
writeFileSync("reports/receiver-starts.csv", csvFormat(scores) + "\n");
