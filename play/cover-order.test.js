import { test } from "node:test";
import assert from "node:assert/strict";
import { csvFormat, groups } from "d3";
import { readFileSync } from "node:fs";
import { compareCover } from "./cover-order.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };

test("D1 cover timing and first reach survive reversed registration", () => {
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
    for (const r of runs) {
      assert.equal(r.unstable, false);
      assert.equal(r.change, 0);
      assert.equal(r.reach, r.reverse);
      assert.equal(r.time, r.reverseTime);
    }
    assert.equal(runs.filter((r) => r.contact && r.review).length, 11);
    if (name === "champion") {
      const flip = runs.find((r) => r.key === 0.3);
      assert.equal(flip.reach, "Defensive reach 1");
      assert.equal(flip.time, 1.6);
      assert.ok(flip.review);
    }
  }
});
