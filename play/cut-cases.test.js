import { test } from "node:test";
import assert from "node:assert/strict";
import { cutCases } from "./cut-cases.js";
const [u9, d5] = cutCases();
test("a cut replay distinguishes the requested velocity, measured entry and later export", () => {
  assert.deepEqual(u9.locked, [2.88, -0.88]);
  assert.deepEqual(
    u9.history.map((x) => Number(x.toFixed(3))),
    [3.6, 1.45],
  );
  assert.equal(u9.track[0].vy, 1.05);
  const first = u9.trials.find((m) => m.title === "Database · entry pace");
  assert.ok(first.vy < 0 && first.vy !== u9.locked[1]);
  assert.equal(first.peak, 132);
  assert.equal(u9.track[first.worst].frame, 128);
  assert.equal(first.p95.toFixed(2), "2.28");
  assert.equal((first.path[5].y - first.path[0].y).toFixed(2), "0.13");
  assert.equal((u9.track[5].y - u9.track[0].y).toFixed(2), "1.83");
});
test("all U9 and D5 cuts share the native clock and keep misses visible", () => {
  assert.deepEqual(
    u9.aims.map((a) => a.frame),
    [118, 130],
  );
  assert.deepEqual(
    d5.aims.map((a) => a.frame),
    [135, 150, 168],
  );
  assert.equal(u9.trials.length, 14);
  assert.equal(d5.trials.length, 8);
  for (const play of [u9, d5]) {
    assert.equal(play.track.length, 56);
    for (const m of play.trials) {
      assert.equal(m.path.length, 56);
      assert.equal(m.path[0].error, 0);
      assert.equal(
        m.path[m.worst].error,
        Math.max(...m.path.map((p) => p.error)),
      );
      assert.notEqual(m.vx, 0);
      if (play === u9) assert.ok(m.p95 > 1.5);
    }
  }
  const u9weighted = u9.trials.find(
    (m) => m.title === "Weighted · 8 directions",
  );
  assert.equal(u9weighted.p95.toFixed(2), "13.76");
  assert.ok(u9weighted.note.includes("134 of 165"));
});
