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
      assert.equal(rows.length, 88);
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
      assert.equal(keys.size, 22);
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
