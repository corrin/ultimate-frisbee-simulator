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
    assert.ok(runs[0].review);
    for (const r of runs) {
      assert.equal(r.unstable, false);
      assert.equal(r.change, 0);
      assert.equal(r.reach, r.reverse);
      assert.equal(r.time, r.reverseTime);
      assert.equal(r.pair, "5 11");
      assert.equal(r.firstContact, 0.65);
      assert.ok(r.firstContact < r.time);
      assert.equal(r.reach, "Offensive reach 2");
    }
    assert.equal(runs.filter((r) => r.contact && r.review).length, 19);
    if (name === "champion") {
      assert.equal(runs.filter((r) => r.cutImpulses > 0).length, 9);
    }
  }
});
