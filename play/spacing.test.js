import { test } from "node:test";
import assert from "node:assert/strict";
import { csvParse, autoType } from "d3";
import { readFileSync } from "node:fs";
import { matchup, playMatchup, spacing, variants } from "./spacing.js";
import { passage } from "./recording.js";
test("entry at the initial sample is distinct from missing the transfer point", () => {
  const p = { x: 0, y: 0 },
    q = { x: 1, y: 0 };
  assert.deepEqual(
    spacing(
      [
        [p, q],
        [q, q],
      ],
      p,
    ),
    { gap: 0, gaps: [1, 0], cutter: 0, defender: null },
  );
});
test("replay every paired report with its original matchup, entry times and review exclusions", () => {
  for (const sprint of [false, true])
    for (const leading of [false, true]) {
      const rows = csvParse(
        readFileSync(
          "reports/spacing" +
            (sprint ? "-sprint" : "") +
            (leading ? "-starts" : "") +
            ".csv",
          "utf8",
        ),
        autoType,
      );
      assert.equal(rows.length, leading ? 84 : 88);
      const keys = new Set();
      for (let i = 0; i < rows.length; i += 4) {
        const { clip, frame, id, defense } = rows[i];
        keys.add([clip, frame].join("/"));
        const source = passage({
          source: "2_" + clip,
          start: frame - 23,
          end: frame,
        });
        const pair = matchup(source);
        assert.equal(source.at(-1).holder, id);
        assert.equal(pair[1].samples[0].team, 1);
        assert.equal(pair[1].order.id, defense);
        const results = variants.map((v) =>
          playMatchup(pair, v, leading, sprint),
        );
        const warning = (r) => !!(r.shifts || r.contact);
        for (const [j, r] of results.entries()) {
          const row = rows[i + j];
          assert.deepEqual(
            [row.clip, row.frame, row.id, row.defense, row.variant],
            [clip, frame, id, defense, variants[j]],
          );
          assert.equal(
            row.review,
            row.flagged || results.slice(0, 2).some(warning),
          );
          assert.equal(row.reviewFour, row.flagged || results.some(warning));
          assert.equal(row.shifts, r.shifts);
          assert.equal(row.contact, r.contact?.t ?? null);
          assert.equal(row.entryO, r.simulated.cutter);
          assert.equal(row.entryD, r.simulated.defender);
          assert.equal(row.recordedGap, r.recorded.gap);
          assert.equal(row.error, r.error);
          assert.equal(row.p95, r.p95);
          assert.equal(r.tracks[0].length, 19);
        }
      }
      assert.equal(keys.size, leading ? 21 : 22);
    }
});
test("scoring coordinates cannot steer the paired motor after orders are frozen", () => {
  const pair = matchup(passage({ source: "2_1", start: 51, end: 74 }));
  const run = playMatchup(pair, "turn", true);
  pair[0].samples.at(-1).x += 10;
  const changed = playMatchup(pair, "turn", true);
  assert.deepEqual(run.tracks, changed.tracks);
  assert.notEqual(run.recorded.gap, changed.recorded.gap);
});
test("braking trials retain all eligible starts and report the shifted recovery", () => {
  const rows = csvParse(
    readFileSync("reports/cutter-entry.csv", "utf8"),
    autoType,
  );
  assert.equal(rows.length, 246);
  assert.equal(rows.filter((r) => r.shared).length, 8 * 12);
  assert.ok(!rows.some((r) => r.clip === 5 && r.frame === 90));
  assert.ok(!rows.some((r) => r.frame === 25 && r.lead === 15));
  for (let i = 0; i < rows.length; i += 6) {
    const { clip, frame, lead } = rows[i];
    const pair = matchup(
      passage({ source: "2_" + clip, start: frame - 18 - lead, end: frame }),
    );
    for (const row of rows.slice(i, i + 6)) {
      const run = playMatchup(pair, "turn", true, row.sprint, row.braking);
      assert.equal(run.simulated.cutter, row.entry);
      assert.equal(run.shifts, row.shifts);
      assert.equal(run.contact?.t ?? null, row.contact);
      assert.equal(run.error, row.gapError);
      assert.equal(run.tracks[0][0].speed, row.entrySpeed);
      if (row.contact != null || row.shifts || row.tracking)
        assert.ok(row.review && !row.shared);
    }
  }
  const recovery = rows.find(
    (r) =>
      r.clip === 5 &&
      r.frame === 71 &&
      r.lead === 15 &&
      r.sprint &&
      r.braking === "arrival",
  );
  assert.equal(recovery.entry, 1.8);
  assert.equal(recovery.shifts, 1);
});
