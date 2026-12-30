import { csvFormat, range, max } from "d3";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { capturePass, catchSeeds } from "./contest.js";
import { pairTrace, pairContest } from "./pair.js";
import { cover } from "./run.js";
import { standing, settled, separationControl } from "./disc.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };
execFileSync("git", [
  "diff",
  "--exit-code",
  "--ignore-submodules=none",
  "HEAD",
  "--",
  "upstream/ultimate-sim",
]);
for (const [prefix, engine] of [
  ["", standing],
  ["settled-", settled],
]) {
  const rows = [],
    seeds = catchSeeds(256);
  for (const i of [-1, ...range(7, 11)]) {
    const plan = i < 0 ? play : cover(play, i / 10);
    const start = passage(play)[0];
    const trace = capturePass(start, plan, engine);
    const frames = pairTrace(trace);
    if ((i === 8 || i === 9) && engine === standing) {
      const seed = 394065380;
      assert.deepEqual(trace.contact.ids, [5, 11]);
      for (const args of [[], [6], [6, 4]])
        assert.deepEqual(pairContest(frames, seed, ...args).attempts, [i === 8 ? "def" : "cut"]);
      if (i === 9) {
        const visual = pairTrace(capturePass(start, plan, {
          ...standing, lineup: (p) => separationControl(p, true),
        }));
        assert.deepEqual(pairContest(visual, seed).attempts, ["def"]);
        assert.deepEqual(pairContest(visual, seed, 6).attempts, ["cut"]);
        assert.deepEqual(pairContest(visual, seed, 6, 4).attempts, ["def"]);
      }
    }
    let native;
    for (const stride of [1, 2, 4, 6])
      for (const offset of range(stride)) {
        const runs = seeds.map((s) => pairContest(frames, s, stride, offset));
        if (
          runs.some(
            (r) =>
              new Set(r.attempts).size !== r.attempts.length ||
              !["complete", "block", "drop", "incomplete"].includes(r.type),
          )
        )
          throw Error("Check attempts");
        native ??= runs;
        const count = (type) => runs.filter((r) => r.type === type).length;
        rows.push({
          key: i < 0 ? "base" : i / 10,
          contact: trace.contact?.t,
          cutImpulse: trace.firstCutExit,
          hz: 120 / stride,
          offset,
          n: runs.length,
          completions: count("complete"),
          blocks: count("block"),
          drops: count("drop"),
          incomplete: count("incomplete"),
          changed: runs.filter((r, j) => r.type !== native[j].type).length,
          maxAttempts: max(runs, (r) => r.attempts.length),
        });
      }
  }
  writeFileSync(
    "reports/" + prefix + "pair-contest.csv",
    csvFormat(rows) + "\n",
  );
}
