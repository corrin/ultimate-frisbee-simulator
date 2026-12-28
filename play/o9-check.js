import { csvFormat, mean, max, min, range } from "d3";
import { writeFileSync } from "node:fs";
import play from "../examples/lane.json" with { type: "json" };
import { standing } from "./disc.js";
import { run, cover, withLeadIn } from "./run.js";
import prefix from "../examples/lead-in.json" with { type: "json" };
import { passage } from "./recording.js";
import { score } from "./score.js";
import { pauseFrame, sprintStart } from "./o9.js";

const first = 120;
const recording = passage({ ...play, start: first });
const reference = passage(play);
const pause = recording[pauseFrame - first];
const runner = (f) => f.players.find((p) => p.id === 9);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const save = (file, rows) =>
  writeFileSync("reports/o9-" + file + ".csv", csvFormat(rows) + "\n");
const checks = recording.map((frame, i) => {
  const p = runner(frame);
  if (
    new Set(frame.players.map((q) => q.id)).size !== 14 ||
    p.team !== 0 ||
    !Number.isFinite(p.x + p.y)
  )
    throw Error("Check O9 track at " + (i + first));
  const speed = (n) =>
    i < n ? null : (distance(p, runner(recording[i - n])) * 10) / n;
  return {
    frame: first + i,
    x: p.x,
    y: p.y,
    speed100ms: speed(1),
    speed500ms: speed(5),
    nearest: min(
      frame.players.filter((q) => q.id !== 9),
      (q) => distance(p, q),
    ),
  };
});
const scores = [],
  summary = [];
for (const [model, { initial, scenario }] of Object.entries({
  standing: { initial: reference[0], scenario: play },
  isolated: sprintStart(play, reference[0], pause, true),
  shared: sprintStart(play, reference[0], pause, false),
  coordinated: {
    initial: { ...pause, t: (pauseFrame - play.start) / 10 },
    scenario: withLeadIn(play, {
      moves: prefix.moves.map(([, ...order]) => [
        (pauseFrame - play.start) / 10,
        ...order,
      ]),
    }),
  },
})) {
  const result = run(initial, scenario, standing);
  const grade = score(reference, result);
  scores.push(...grade.rows.map((row) => ({ model, ...row })));
  reference.forEach((f, i) => {
    const p = runner(result.frames[i]);
    Object.assign(checks[i + play.start - first], {
      [model + "MotorSpeed"]: p.speed,
      [model + "Speed500ms"]:
        i < 5 ? null : distance(p, runner(result.frames[i - 5])) / 0.5,
      [model + "Error"]: distance(p, runner(f)),
    });
  });
  const p95 = (id) => grade.rows.find((r) => r.id === id).p95;
  const sweep = range(18)
    .map((i) => run(initial, cover(scenario, i / 10), standing).event.kind[0])
    .join("");
  summary.push({
    model,
    meanP95: mean(grade.rows, (r) => r.p95),
    worstP95: max(grade.rows, (r) => r.p95),
    D1: p95(1),
    O2: p95(2),
    O9: p95(9),
    gapError: Math.abs(grade.predicted - grade.observed),
    reach: result.event.kind,
    ids: result.event.ids?.join(" "),
    time: result.event.t,
    flagged: grade.flagged,
    sweep,
  });
}
save("track", checks);
save("players", scores);
save("comparison", summary);
console.table(summary);
console.log(
  "peak 0.1 and 0.5 s speeds, minimum spacing",
  max(checks, (r) => r.speed100ms),
  max(checks, (r) => r.speed500ms),
  min(checks, (r) => r.nearest),
);
