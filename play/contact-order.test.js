import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { csvParse, csvFormat, autoType, groups, extent } from "d3";
import { compareContact } from "./contact-order.js";
import { passage } from "./recording.js";

test("both upstream motors replay all six registrations at the recording clock", () => {
  const data = csvParse(
    readFileSync("reports/contact-order.csv", "utf8"),
    autoType,
  );
  const cases = groups(data, (r) => r.clip + "/" + r.frame);
  assert.equal(cases.length, 22);
  for (const [, rows] of cases) {
    const { clip, frame, third } = rows[0];
    const source = passage({
      source: "2_" + clip,
      start: frame - 23,
      end: frame,
    });
    const actual = compareContact(source, third);
    assert.equal(rows.length, 12);
    assert.equal(csvFormat(actual), csvFormat(rows, Object.keys(actual[0])));
    for (const [engine, runs] of groups(actual, (r) => r.engine)) {
      assert.equal(new Set(runs.map((r) => r.registration)).size, 6);
      if (engine === "lab") assert.ok(runs.every((r) => r.shifts === null));
      if (clip === 1 && frame === 113) {
        assert.equal(third, 5);
        assert.ok(runs.every((r) => r.contact != null && r.entry === null));
        const [lo, hi] = extent(runs, (r) => r.gap);
        assert.ok(hi - lo > 0.2);
      }
    }
  }
});

import { scoreReceptions, summary } from "./contact-score.js";
test("comparison scores each recording once and rejects incomplete opponents", () => {
  const runs = csvParse(
    readFileSync("reports/contact-order.csv", "utf8"),
    autoType,
  );
  const scores = scoreReceptions(runs);
  assert.equal(
    csvFormat(scores) + "\n",
    readFileSync("reports/contact-score.csv", "utf8").replaceAll("\r\n", "\n"),
  );
  assert.equal(scores.length, 22);
  assert.ok(scores.every((r) => r.review && r.labPlant === "unknown"));
  const { win, loss, tie } = summary(scores);
  assert.equal(win + loss + tie, 22);
  assert.throws(() => scoreReceptions(runs.slice(1)), /Mismatched/);
  const bad = runs.slice(0, 12);
  bad[0] = { ...bad[0], registration: bad[1].registration };
  assert.throws(() => scoreReceptions(bad), /Incomplete/);
});
