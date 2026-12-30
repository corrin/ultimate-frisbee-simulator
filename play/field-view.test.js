import { test } from "node:test";
import assert from "node:assert/strict";
import entries from "../examples/airborne-openings.json" with { type: "json" };
import trials from "../examples/airborne-checks.json" with { type: "json" };
import { exposure } from "./field-view.js";

test("every Q2 exposure stays inside the live simulation and steps both ways", () => {
  for (const opening of entries) {
    const end = trials.find(
      (t) => t.clip === opening.clip && t.pass === opening.pass,
    ).tag;
    for (const hz of [120, 240]) {
      const last = ((end - opening.frame) * hz) / 10;
      const seen = new Set();
      for (let step = 0; step <= last; step++) {
        const { frame, tick, delta } = exposure(opening, hz, last, step);
        assert.ok(tick >= 0 && tick <= last);
        assert.ok(
          Math.abs(delta) <= 0.5 / hz + 1e-8 || tick === 0 || tick === last,
        );
        assert.equal(exposure(opening, hz, last, tick).frame, frame);
        if (!seen.has(frame) && seen.size) {
          assert.equal(exposure(opening, hz, last, step, -1).frame, frame - 1);
          assert.equal(exposure(opening, hz, last, step - 1, 1).frame, frame);
        }
        seen.add(frame);
      }
      assert.equal(seen.size, 1 + Math.max(...seen) - Math.min(...seen));
      assert.equal(exposure(opening, hz, last, 0, -1).frame, Math.min(...seen));
      assert.equal(
        exposure(opening, hz, last, last, 1).frame,
        Math.max(...seen),
      );
    }
  }
});

test("camera review distinguishes the last exposure from the O6 thumb check", () => {
  const stop = exposure({ clip: 5, pass: 2, frame: 66 }, 120, 37, 37);
  assert.equal(stop.frame, 428);
  assert.equal(stop.tick, 36);
  assert.ok(stop.pass.disc[428]);
  const thigh = exposure({ clip: 5, pass: 4, frame: 122 }, 240, 109, 109);
  assert.equal(thigh.tick, 109);
  assert.equal(thigh.frame, 602);
  assert.equal(thigh.pass.disc[602], undefined);
  assert.ok(thigh.delta > 0.013 && thigh.delta < 0.014);
  const long = exposure({ clip: 5, pass: 1, frame: 17 }, 120, 240, 240);
  assert.equal(long.frame, 333);
  assert.equal(long.tick, 240);
  assert.equal(
    exposure({ clip: 2, pass: 4, frame: 141 }, 120, 108, 0).frame,
    413,
  );
});
