import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { csvFormat, mean } from "d3";
import { sweep, widthScreen } from "./check-crossing.js";
import { passage } from "./recording.js";
import { matchup, holdWidth, playMatchup, crossing } from "./spacing.js";

test("D5 can cross without granting O6 a clean reception", () => {
  const rows = sweep();
  assert.equal(
    csvFormat(rows),
    readFileSync("reports/crossing.csv", "utf8")
      .trim()
      .replaceAll("\r\n", "\n"),
  );
  const trio = matchup(
    passage({ source: "2_1", start: 90, end: 113 }),
    true,
  ).filter((r) => [6, 12, 5].includes(r.order.id));
  assert.deepEqual(
    trio.map((r) => r.order.id),
    [6, 12, 5],
  );
  const alternate = holdWidth(trio[2]);
  assert.deepEqual(alternate, {
    ...trio[2],
    cue: { ...trio[2].cue, targetZ: 40.5 },
  });
  for (const wide of [false, true]) {
    const actors = wide ? [trio[0], trio[1], alternate] : trio;
    const run = playMatchup(actors, "turn");
    const data = rows.filter(
      (r) =>
        r.clip === 1 &&
        r.engine === "disc" &&
        r.wide === wide &&
        r.leadFrames === 0,
    );
    assert.equal(data.length, 6);
    for (const row of data) {
      assert.equal(row.clearAt, crossing(run.tracks).clearAt);
      assert.equal(row.clearAt, wide ? 0.8 : null);
      assert.equal(row.recordedClearAt, 0.8);
      assert.equal(row.gap, run.simulated.gap);
      assert.equal(row.entry, 1.8);
      assert.ok(row.contact < row.entry);
      assert.equal(row.cutImpulses, run.cutExits.length);
      assert.equal(row.contact, run.contact.t);
    }
  }
  const o11 = rows.filter(
    (r) => r.clip === 2 && r.engine === "disc" && r.leadFrames === 0,
  );
  assert.equal(o11.length, 6);
  assert.ok(o11.every((r) => r.contact === 0 && r.peakAt > r.recordedPeakAt));
});
test("holding width helps the D5 crossing but worsens overall help tracking", () => {
  const rows = widthScreen();
  assert.equal(
    csvFormat(rows),
    readFileSync("reports/width.csv", "utf8").trim().replaceAll("\r\n", "\n"),
  );
  for (const lead of [false, true]) {
    const runs = rows.filter((r) => r.lead === lead);
    const baseline = runs.filter((r) => !r.wide),
      wide = runs.filter((r) => r.wide);
    assert.equal(baseline.length, 22);
    assert.equal(wide.length, 22);
    const o6 = (data) => data.find((r) => r.clip === 1 && r.frame === 113);
    assert.ok(o6(wide).helpP95 < o6(baseline).helpP95);
    assert.ok(mean(wide, (r) => r.helpP95) > mean(baseline, (r) => r.helpP95));
  }
});
