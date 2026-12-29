import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { autoType, csvParse } from "d3";
import { passage } from "./recording.js";
import { positionFrame } from "./approach-vector.js";
import { approaches, o10Start, throughApproach } from "./receiver-start.js";
import starts from "../examples/o10-starts.json" with { type: "json" };
const prefix = passage({ source: "2_5", start: 21, end: 25 });
const o10 = (f) => f.players.find((p) => p.id === 10);

test("the head and shadow alternative can change only O10's opening request", () => {
  const original = positionFrame(prefix, 4);
  assert.deepEqual(o10Start(prefix, "positions"), original);
  for (const name of Object.keys(approaches)) {
    const order = o10Start(prefix, name);
    assert.deepEqual(
      order.players.filter((p) => p.id !== 10),
      original.players.filter((p) => p.id !== 10),
    );
    const masked = structuredClone(prefix);
    for (const f of masked) {
      f.holder = null;
      for (const p of f.players)
        Object.assign(p, { vx: 9, vy: -5, selected: true });
    }
    assert.deepEqual(o10Start(masked, name), order);
  }
  assert.deepEqual(o10(o10Start(prefix, "both")), {
    ...o10(original),
    ...starts.fixed,
  });
  assert.equal(o10(o10Start(prefix, "head")).vx, o10(original).vx);
  assert.equal(o10(o10Start(prefix, "motion")).y, o10(original).y);
  assert.ok(
    Math.abs(o10(o10Start(prefix, "trackLine")).vx - o10(original).vx) > 0.01,
  );
  assert.deepEqual(
    o10Start(prefix, "both", "radial").players.find((p) => p.id === 10),
    { ...o10(original), ...starts.radial },
  );
  assert.throws(() => o10Start([...prefix, prefix.at(-1)], "both"), /five/);
  assert.throws(() => o10Start(prefix, "both", "future"), /camera/);
});

test("score only the eight clear O10 steps and withhold interrupted paths", () => {
  const marks = csvParse(
    readFileSync("reports/receiver-shadow.csv", "utf8"),
    autoType,
  )
    .filter(
      (r) =>
        r.camera === "fixed" &&
        r.id === 10 &&
        r.video >= 297 &&
        r.clear === "True",
    )
    .map((m) => ({ ...m, clear: true }));
  const run = passage({ source: "2_5", start: 25, end: 33 });
  const score = throughApproach(run, marks);
  assert.equal(score.length, 9);
  assert.equal(score[0].displacementGap, 0);
  assert.ok(score.every((s) => s.trackGap === 0));
  assert.deepEqual(throughApproach(run.slice(0, -1), marks), []);
  assert.throws(
    () =>
      throughApproach(
        run,
        marks.map((m, i) => ({ ...m, clear: i !== 8 })),
      ),
    /jump/,
  );
  const displaced = structuredClone(run);
  for (const f of displaced) o10(f).x += 1;
  const other = throughApproach(displaced, marks);
  assert.ok(
    other.every(
      (r, i) => Math.abs(r.displacementGap - score[i].displacementGap) < 1e-9,
    ),
  );
  assert.ok(other.every((r) => Math.abs(r.trackGap - 1) < 1e-9));
});
