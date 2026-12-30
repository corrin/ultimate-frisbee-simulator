import { writeFileSync } from "node:fs";
import { csvFormat, min } from "d3";
import starts from "../examples/airborne-openings.json" with { type: "json" };
import checks from "../examples/airborne-checks.json" with { type: "json" };
import { passage } from "./recording.js";
import { openPass, readPass } from "./read-pass.js";
import { airborneRequest, airReview } from "./airborne.js";
import { cutRoles, matchPair, mockCuts, cutReview } from "./cut-in-flight.js";

const trials = [],
  traces = [];
for (const [clip, number, frame] of [
  [5, 1, 17],
  [2, 4, 141],
  [5, 2, 66],
  [5, 4, 123],
]) {
  const key = { clip, pass: number, frame };
  const same = (s) => s.clip === clip && s.pass === number;
  const { tag, receiver } = checks.find(same);
  const { fits } = starts.find((s) => same(s) && s.frame === frame);
  const source = "2_" + clip;
  const request = airborneRequest(
    passage({ source, start: frame - 2, end: frame }),
  );
  const pair = matchPair(request.players, receiver);
  const script = passage({ source, start: frame, end: tag });
  const reference = passage({
    source,
    start: frame,
    end: tag,
    velocities: true,
  });
  for (const [flight, { disc }] of Object.entries(fits)) {
    for (const hz of [120, 240]) {
      const runs = [];
      const world = openPass(request, disc);
      for (const role of Object.keys(cutRoles)) {
        const trial = await readPass(world, {
          policy: "left",
          dt: 1 / hz,
          duration: (tag - frame) / 10,
          cutRequest: mockCuts(script, pair, role),
        });
        const { metrics, rows } = airReview(
          trial,
          reference,
          request,
          receiver,
        );
        const {
          status,
          stopped,
          contact,
          touched,
          cleanStart,
          through,
          receiverSight,
          receiverMove,
          maxMiss,
        } = metrics;
        const label = { ...key, flight, hz, role, ...pair };
        runs.push({
          data: {
            ...label,
            status,
            stopped,
            contact,
            touched,
            cleanStart,
            maxMiss,
            through,
            receiverSight,
            receiverMove,
          },
          rows,
        });
        for (const row of rows) {
          if (row.id !== receiver && row.id !== pair.defender) continue;
          traces.push({ ...label, ...row });
        }
      }
      const through = min(runs, (r) => r.data.through ?? 0);
      for (const { data, rows } of runs)
        trials.push({ ...data, ...cutReview(rows, pair, through) });
      console.log(
        clip,
        number,
        frame,
        flight,
        hz,
        trials.length,
        through,
        ...runs.map((r) => r.data.status),
      );
    }
  }
}
writeFileSync("reports/cut-in-flight.csv", csvFormat(trials) + "\n");
writeFileSync("reports/cut-in-flight-paths.csv", csvFormat(traces) + "\n");
