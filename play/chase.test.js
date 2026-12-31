import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { autoType, csvParse } from "d3";
import attempts from "../examples/chase.json" with { type: "json" };
import facing from "../examples/facing.json" with { type: "json" };
import { chaseLineups, comparison, surfaceLimit } from "./check-whole.js";
import { wholeScore, target } from "./whole-score.js";
import { referencePass } from "./rehearse.js";

const [plan] = attempts;
const original = facing.find((p) => p.clip === 2 && p.number === 4);
const { track: published } = comparison(original);
const { track, check } = comparison(plan, "chase");

test("a new estimate for the crossing cannot replace another UFA runner or a stale track", () => {
  const rows = csvParse(readFileSync("examples/chase-reference.csv", "utf8"), autoType);
  const frozen = structuredClone(published);
  const compare = (values) => chaseLineups(published, plan.frame - 1, values);
  assert.deepEqual(compare(rows.toReversed()), track);
  assert.deepEqual(published, frozen);
  assert.equal(rows.length, 45);
  assert.throws(() => compare(rows.slice(1)), /Incomplete/);
  for (const corrupt of [{ originalX: 0 }, { frame: 0 }, { id: 9 }, { x: NaN }, rows[1]])
    assert.throws(() => compare([{ ...rows[0], ...corrupt }, ...rows.slice(1)]), /Mismatched/);
  assert.throws(() => comparison(facing.find((p) => p.clip === 5), "chase"), /Wrong throw/);
});

test("O12 makes the same throw and eleven players get the same cues", () => {
  assert.deepEqual(plan.launch, original.launch);
  assert.deepEqual(plan.reception, original.reception);
  assert.equal(plan.orders.length, 14);
  for (const p of plan.orders) {
    const before = original.orders.find((q) => p.id === q.id);
    const repeat = (list) => list.flatMap((r) => [r, r]);
    assert.equal(p.hz, 20);
    if ([1, 4, 6].includes(p.id)) {
      assert.notDeepEqual(p.start, before.start);
      continue;
    }
    const expected = { ...before, hz: 20, cuts: repeat(before.cuts) };
    if (before.faces) expected.faces = repeat(before.faces);
    assert.deepEqual(p, expected);
    for (const [i, row] of track.entries()) {
      const find = (q) => q.id === p.id;
      assert.deepEqual(row.players.find(find), published[i].players.find(find));
      assert.equal(row.t, published[i].t);
    }
  }
});

test("the alternate chase changes the marking gap without changing the D3 and O5 stop", async () => {
  const saved = csvParse(readFileSync("reports/chase-play.csv", "utf8"), autoType);
  for (const hz of [120, 240]) {
    const run = await referencePass(plan, { hz });
    const warning = surfaceLimit(plan, run, hz, "chase");
    const score = wholeScore(plan, check, track, run, hz, warning);
    const againstOriginal = wholeScore(plan, check, published, run, hz, warning);
    const s = score.summary;
    const row = saved.find((p) => p.hz === hz);
    for (const k of ["ids", "through", "reviewAt", "stopAt", "playerPeak", "jointDiscPeak"])
      assert.equal(s[k], row[k]);
    assert.equal(run.decisions.length, 0);
    assert.equal(s.ids, "3 5");
    assert.equal(s.reviewAt, 1.075);
    assert.ok(s.through < s.reviewAt && s.reviewAt < s.stopAt);
    assert.ok(s.playerPeak < target && s.jointDiscPeak < target);
    assert.ok(againstOriginal.summary.playerPeak > 5);
    assert.equal(againstOriginal.summary.jointDiscPeak, s.jointDiscPeak);
    const { players } = run.history[0];
    const defender = players.find((p) => p.id === 1);
    const receiver = players.find((p) => p.id === 9);
    assert.ok(Math.abs(Math.hypot(defender.x - receiver.x, defender.y - receiver.y) - 5.15) < 0.02);
  }
});
