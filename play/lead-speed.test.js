import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { autoType, csvParse } from "d3";
import { compareSpeed } from "./check-lead-speed.js";

const o6 = { clip: 3, frame: 287, id: 6, holder: 7 };
const direct = (rows) =>
  rows.find((r) => r.mode === "sprint" && !r.bend && r.braking === "arrival");

test("O6 reaches the run cap on the long approach and the requested speed in sprint", () => {
  for (const traffic of ["solo", "team"]) {
    const r = direct(compareSpeed(o6, [], 22, traffic));
    assert.ok(r.requested > r.runCap && r.requested < r.sprintCap);
    assert.ok(Math.abs(r.boundarySpeed - r.runCap) < 1e-9);
    assert.ok(Math.abs(r.sprintBoundarySpeed - r.requested) < 1e-9);
    assert.ok(r.sprintSpeed < r.observedSpeed);
    assert.ok(
      r.sprintInitialError < r.initialError && r.sprintInitialError > 3,
    );
    if (traffic === "team") {
      assert.equal(r.first, "4/7");
      assert.equal(r.sprintFirst, r.first);
      assert.equal(r.contact, -151 * (1 / 120));
    } else assert.equal(r.contact, undefined);
    assert.equal(r.sprintContact, r.contact);
    assert.equal(r.entry, 1.8);
    assert.equal(r.sprintEntry, 1.8);
  }
});

test("O6 cannot reach either speed limit in half a second", () => {
  const r = direct(compareSpeed(o6, [], 5, "solo"));
  assert.ok(r.requested > r.runCap);
  assert.ok(r.boundarySpeed < r.runCap);
  assert.ok(Math.abs(r.boundarySpeed - r.sprintBoundarySpeed) < 1e-9);
  assert.ok(Math.abs(r.initialError - r.sprintInitialError) < 1e-9);
});

test("O6's earlier entry with the 15-frame request remains disputed", () => {
  const r = direct(compareSpeed(o6, [], 22, "team", 15));
  assert.equal(r.entry, 1.8);
  assert.equal(r.sprintEntry, r.recorded);
  assert.equal(r.sprintFirst, "4/7");
  assert.ok(r.sprintContact < 0);
});

test("O6's clip 5 approach is below the run cap", () => {
  const key = { clip: 5, frame: 71, id: 6, holder: 10 };
  const r = direct(compareSpeed(key, [], 16, "team"));
  assert.ok(r.requested < r.runCap);
  assert.ok(Math.abs(r.sprintSpeed - r.speed) < 1e-9);
  assert.equal(r.sprintEntry, r.entry);
});

test("the faster approach improves O10's path but worsens the defender gap", () => {
  const r = direct(
    compareSpeed({ clip: 5, frame: 37, id: 10, holder: 6 }, [], 19, "team"),
  );
  assert.ok(r.sprintP95 < r.p95);
  assert.ok(r.sprintGapError > r.gapError);
  assert.equal(r.sprintEntry, null);
  assert.equal(r.sprintContact, 21 * (1 / 120));
  assert.equal(r.sprintFirst, "8/14");
});

test("the run controls reproduce every continuous approach", () => {
  const read = (name) =>
    csvParse(readFileSync("reports/" + name + ".csv", "utf8"), autoType);
  const key = (r) =>
    [
      r.clip,
      r.frame,
      r.traffic,
      r.lead,
      r.orderFrames,
      r.mode,
      r.bend,
      r.braking,
    ].join();
  const rows = read("lead-speed").filter((r) => !r.excluded);
  assert.equal(new Set(rows.map((r) => [r.clip, r.frame].join())).size, 20);
  const byKey = new Map(rows.map((r) => [key(r), r]));
  assert.equal(byKey.size, rows.length);
  for (const control of read("continuous").filter((r) => !r.excluded)) {
    const match = byKey.get(key(control));
    assert.ok(match);
    for (const field of [
      "entry",
      "speed",
      "initialError",
      "p95",
      "contact",
      "gapError",
      "shifts",
    ])
      assert.equal(match[field], control[field]);
  }
});
