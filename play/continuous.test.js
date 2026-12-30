import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { autoType, csvParse } from "d3";
import { stableLead } from "./check-continuous.js";
import { approaches } from "./check-o6.js";

const read = (name) =>
  csvParse(readFileSync("reports/" + name + ".csv", "utf8"), autoType);
const sprint = (rows) =>
  rows.find((r) => r.mode === "sprint" && !r.bend && r.braking === "arrival");

test("the continuous comparison retains every eligible 1.5 s control", () => {
  const rows = read("continuous");
  const controls = rows.filter((r) => r.lead === 15);
  const prior = read("o6-approach").filter(
    (r) => r.lead === 15 && !r.excluded && !(r.clip === 3 && r.frame === 137),
  );
  assert.equal(controls.length, 240);
  assert.deepEqual(
    controls.map(({ limit, orderFrames, initialOverlap, ...r }) => r),
    prior,
  );
  assert.equal(rows.filter((r) => r.excluded).length, 4);
  for (const row of rows.filter((r) => !r.excluded)) {
    assert.ok(row.lead <= row.limit);
    assert.equal(row.initialOverlap, row.contact === -row.lead / 10);
  }
});

test("clip 5's extra approach frame exposes D9 and O10 before either O6 arrival", () => {
  const key = { clip: 5, frame: 71, id: 6, holder: 10 };
  assert.equal(stableLead(key), 16);
  assert.equal(approaches(key, [], 17, "team")[0].excluded, "pivot");
  const original = sprint(approaches(key, [], 15, "team"));
  assert.equal(original.contact, -1.5);
  const frozen = sprint(approaches(key, [], 16, "team", 15));
  const longer = sprint(approaches(key, [], 16, "team"));
  assert.equal(frozen.entry, frozen.recorded);
  assert.equal(longer.entry, 1.8);
  for (const r of [frozen, longer]) {
    assert.equal(r.first, "9/10");
    assert.equal(r.contact, -176 * (1 / 120));
    assert.ok(r.initialError > 1.9 && r.initialError < original.initialError);
  }
});

test("clip 3 distinguishes contact during the approach from an initial overlap", () => {
  const key = { clip: 3, frame: 287, id: 6, holder: 7 };
  assert.equal(stableLead(key), 22);
  const frozen = sprint(approaches(key, [], 22, "team", 15));
  assert.equal(frozen.first, "4/7");
  assert.ok(frozen.contact > -2.2 && frozen.contact < 0);
  const longer = sprint(approaches(key, [], 22, "team"));
  assert.equal(longer.first, "4/7");
  assert.equal(longer.contact, -151 * (1 / 120));
  assert.ok(longer.contact > frozen.contact);
  assert.equal(longer.entry, 1.8);
  assert.ok(longer.initialError > 3.6);
});
