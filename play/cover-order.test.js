import { test } from "node:test";
import assert from "node:assert/strict";
import { csvFormat, groups } from "d3";
import { readFileSync } from "node:fs";
import { compareCover } from "./cover-order.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };

test("O2 reach stays stable until the D1 cover variants expose registration sensitivity", () => {
  const rows = compareCover(passage(play));
  assert.equal(
    csvFormat(rows) + "\n",
    readFileSync("reports/cover-order.csv", "utf8").replaceAll("\r\n", "\n"),
  );
  for (const [name, runs] of groups(rows, (r) => r.name)) {
    assert.equal(runs.length, 19);
    assert.equal(runs[0].key, "base");
    assert.equal(runs[0].reach, "Offensive reach 2");
    assert.ok(!runs[0].review);
    assert.deepEqual(
      runs.filter((r) => r.unstable).map((r) => r.key),
      [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6],
    );
    assert.ok(runs.filter((r) => r.unstable).every((r) => r.review));
    if (name === "champion") {
      const flip = runs.find((r) => r.key === 0.3);
      assert.equal(flip.reach, "Defensive reach 1");
      assert.equal(flip.reverse, "Offensive reach 2");
    }
  }
});
