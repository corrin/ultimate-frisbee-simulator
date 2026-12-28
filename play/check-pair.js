import { csvFormat, range, max } from "d3";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { capturePass, catchSeeds } from "./contest.js";
import { pairTrace, pairContest } from "./pair.js";
import { cover } from "./run.js";
import { standing, settled } from "./disc.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };
const git = (...args) =>
  execFileSync("git", ["-C", "upstream/ultimate-sim", ...args], {
    encoding: "utf8",
  }).trim();
if (
  git("rev-parse", "HEAD") !== "f7a2c193130e01f2bc6bd22e7f5e0e8cf28fcc8e" ||
  git("status", "--porcelain", "--", "src")
)
  throw Error("Expected clean pinned Cutting Lab");
for (const [prefix, engine] of [
  ["", standing],
  ["settled-", settled],
]) {
  const rows = [],
    seeds = catchSeeds(256);
  for (const i of [-1, ...range(7, 11)]) {
    const frames = pairTrace(
      capturePass(passage(play)[0], i < 0 ? play : cover(play, i / 10), engine),
    );
    if (i === 9 && engine === standing) {
      const seed = 394065380;
      assert.deepEqual(pairContest(frames, seed).attempts, ["def"]);
      assert.deepEqual(pairContest(frames, seed, 6).attempts, ["cut"]);
      assert.deepEqual(pairContest(frames, seed, 6, 4).attempts, ["def"]);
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
