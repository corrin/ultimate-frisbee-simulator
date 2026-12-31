import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { csvFormat } from "d3";
import { rows, scores } from "./check-pace.js";
import { paceTrials } from "./contact-score.js";

test("all 22 receptions retain the champion and all six orders", () => {
  assert.equal(scores.length, 22 * paceTrials.size);
  assert.equal(rows.length, 22 * 6 * (paceTrials.size + 1));
  assert.equal(
    csvFormat(scores),
    readFileSync("reports/pace.csv", "utf8").trim().replaceAll("\r\n", "\n"),
  );
  assert.ok(rows.every((r) => r.change === 0));
  assert.ok(scores.every((r) => !r.discUnstable && !r.candidateUnstable));
});
test("every O6 entry follows disputed contact regardless of first-leg pace", () => {
  const trio = rows.filter((r) => r.clip === 1 && r.frame === 113);
  assert.equal(trio.length, 6 * (paceTrials.size + 1));
  for (const r of trio) {
    assert.equal(r.recordedEntry, 1.6);
    assert.equal(r.recordedGap.toFixed(3), "0.640");
    assert.equal(r.entry, r.engine === "disc" ? 1.8 : r.engine === "paceCutter" ? 1.7 : null);
    if (r.entry !== null) assert.ok(r.contact < r.entry);
    assert.ok(r.contact != null);
    assert.equal(r.shifts, 0);
  }
});
test("the heading orders lose the O6 entry and two O12 entries", () => {
  const trial = scores.filter((r) => r.challenger === "paceHeading");
  assert.deepEqual(
    trial
      .filter((r) => !r.discMiss && r.candidateMiss)
      .map((r) => [r.clip, r.frame, r.id]),
    [
      [1, 113, 6],
      [3, 43, 12],
      [3, 192, 12],
    ],
  );
  assert.ok(trial.every((r) => r.candidatePlant === "clear"));
});
