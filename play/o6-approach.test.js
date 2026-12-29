import assert from "node:assert/strict";
import { test } from "node:test";
import { csvParse, autoType } from "d3";
import { readFileSync } from "node:fs";
import { approaches } from "./check-o6.js";

const read = (name) =>
  csvParse(readFileSync("reports/" + name + ".csv", "utf8"), autoType);

test("stationary O6 audit reproduces every team control with inferred bends", () => {
  const rows = read("o6-approach").filter(
    (r) =>
      r.traffic === "team" &&
      !r.lead &&
      r.bend &&
      r.mode === "run" &&
      r.braking === "stop",
  );
  assert.equal(rows.length, 22);
  for (const r of read("roster").filter((r) => r.variant === "turn")) {
    const row = rows.find((p) => p.clip === r.clip && p.frame === r.frame);
    assert.equal(row.contact, r.contact);
    assert.equal(row.entry, r.entry);
    assert.equal(row.gapError, Math.abs(r.fullGap - r.recorded));
    assert.equal(row.heading, null);
    assert.equal(row.initialError, 0);
  }
});

for (const [clip, frame, holder, first] of [
  [3, 287, 7, "5/13"],
  [5, 71, 10, "8/14"],
]) {
  test(
    "O6's late entry survives removing the other players in clip " + clip,
    () => {
      const key = { clip, frame, holder, id: 6 };
      for (const traffic of ["solo", "team"]) {
        const rows = approaches(key, [], 15, traffic);
        assert.equal(rows.length, 12);
        for (const r of rows) {
          assert.equal(r.first, traffic === "solo" ? undefined : first);
          assert.equal(r.contact, traffic === "solo" ? undefined : -1.5);
          assert.equal(r.shifts, 0);
          assert.ok(r.initialError > 2);
          assert.equal(r.recorded, 1.7);
          const reaches =
            r.mode === "sprint" &&
            r.braking !== "stop" &&
            (!r.bend || clip === 5);
          assert.equal(r.entry, reaches ? 1.8 : null);
        }
      }
      const nearby = approaches(key, [], 13, "team").find(
        (r) => !r.bend && r.mode === "sprint" && r.braking === "arrival",
      );
      assert.equal(nearby.entry, 1.8);
      assert.equal(nearby.first, clip === 3 ? undefined : "9/10");
    },
  );
}
