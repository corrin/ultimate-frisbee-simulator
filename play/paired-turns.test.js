import { test } from "node:test";
import assert from "node:assert/strict";
import { autoType, csvParse, min } from "d3";
import { readFileSync } from "node:fs";
import { pairedTurns } from "./check-paired-turns.js";
import { passage } from "./recording.js";
import { receiverRun } from "./receiver.js";
import { matchup, playMatchup } from "./spacing.js";

const read = (name) =>
  csvParse(readFileSync("reports/" + name + ".csv", "utf8"), autoType);

test("the crossed routes reproduce both full-roster controls and the isolated pair", () => {
  const rows = read("paired-turns");
  const controls = read("roster");
  assert.equal(rows.length, 22 * 3 * 4);
  assert.equal(controls.length, 44);
  for (const r of controls) {
    const selected = rows.filter(
      (p) =>
        p.clip === r.clip &&
        p.frame === r.frame &&
        p.variant === r.variant &&
        p.id === r.id &&
        p.defense === r.defense,
    );
    assert.deepEqual(
      selected.map((p) => p.traffic),
      ["pair", "direct", "turn"],
    );
    for (const p of selected.filter(
      (p) => p.traffic === "pair" || p.traffic === r.variant,
    )) {
      const pair = p.traffic === "pair";
      assert.equal(p.contact, pair ? r.pairContact : r.contact);
      assert.equal(p.cutExits, pair ? r.pairCutExits : r.cutExits);
      assert.equal(p.review, !!(r.tracking || p.contact != null || p.shifts || p.cutExits));
      assert.equal(p.entry, pair ? r.pairEntry : r.entry);
      assert.equal(
        p.gapError,
        Math.abs((pair ? r.pairGap : r.fullGap) - r.recorded),
      );
    }
  }
});

test("D12's bend brings contact and surrounding routes decide O6's disputed entry", () => {
  const rows = pairedTurns({
    clip: 1,
    frame: 113,
    id: 6,
    defense: 12,
    tracking: false,
  });
  const pair = rows.filter((r) => r.traffic === "pair");
  assert.deepEqual(
    pair
      .filter((r) => r.contact != null)
      .map((r) => r.variant)
      .sort(),
    ["defender", "turn"],
  );
  const turns = rows.filter((r) => r.variant === "turn");
  assert.deepEqual(
    turns.map((r) => r.entry),
    [1.8, null, 1.8],
  );
  for (const r of turns) {
    assert.equal(r.first, "6/12");
    assert.equal(Math.round(r.contact * 120), 72);
    assert.ok(r.review);
  }
});

test("O6 misses both clear receptions without a defender or other traffic", () => {
  for (const [clip, frame] of [
    [3, 287],
    [5, 71],
  ]) {
    const pair = matchup(
      passage({ source: "2_" + clip, start: frame - 23, end: frame }),
      true,
    ).slice(0, 2);
    const { samples, order, cue } = pair[0];
    assert.equal(order.id, 6);
    const target = samples.at(-1);
    for (const variant of ["direct", "turn"]) {
      const solo = receiverRun(
        samples[0],
        order,
        6,
        null,
        variant === "turn" ? cue : null,
      );
      const paired = playMatchup(pair, variant);
      assert.deepEqual(solo.samples, paired.tracks[0]);
      assert.ok(
        min(solo.samples, (p) => Math.hypot(p.x - target.x, p.y - target.y)) >
          2.4,
      );
      assert.equal(paired.simulated.cutter, null);
    }
  }
});
