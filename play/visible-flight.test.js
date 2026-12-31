import { aroundO11 } from "./lane-fixtures.js";
import { heldApproach } from "./check-held-approaches.js";
import test from "node:test";
import assert from "node:assert/strict";
import { probeGrip } from "./hands.js";
import { reactive, followFlight } from "./sight.js";
import { run } from "./run.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };
const start = passage(play)[0];
const fake = [
  [0.4, "windup"],
  [0.7, "fake"],
];
function replay(at, gestures = [], cue = "size", shape = "round") {
  return run(
    start,
    { ...aroundO11, gestures, pass: { ...play.pass, at } },
    probeGrip(reactive(shape, undefined, false, cue)),
  );
}
test("O2 waits through a real grip windup and retraction without a release signal", () => {
  const hold = replay(Infinity);
  const feint = replay(Infinity, fake);
  assert.deepEqual(feint.frames.slice(0, 5), hold.frames.slice(0, 5));
  assert.notDeepEqual(feint.frames[7].disc, hold.frames[7].disc);
  assert.equal(feint.releaseTime, undefined);
  for (const r of [hold, feint]) assert.ok(r.log.every((o) => !o.order));
  const later = replay(1.6, fake);
  const before = (r) => r.log.filter((o) => o.captured < 1.6);
  assert.deepEqual(before(feint), before(later));
  assert.equal(later.log.find((o) => o.order).delivered, 1.9);
  for (const row of later.log)
    assert.deepEqual(Object.keys(row.visual).sort(), ["gap", "size"]);
});
test("a later throw moves O2's cut without giving O2 the clock", () => {
  for (const shape of ["round", "box"]) {
    for (const at of [1.2, 1.6]) {
      const result = replay(at, [], "size", shape);
      const orders = result.log.filter((o) => o.order);
      assert.equal(orders.length, 1);
      assert.ok(Math.abs(orders[0].captured - at - 0.1) < 1e-9);
      assert.ok(Math.abs(orders[0].delivered - at - 0.3) < 1e-9);
      assert.ok(orders[0].delivered < result.event.t);
    }
  }
  assert.ok(replay(1.2, [], "gap").log.every((o) => !o.order));
});
test("a hidden disc breaks the sequence and a single visible sample cannot trigger a cut", () => {
  const memory = {};
  for (const size of [0.4, null, 0.7, 0.6])
    assert.equal(followFlight({ size }, memory, "size"), undefined);
  assert.equal(followFlight({ size: 0.8 }, memory, "size").mode, "sprint");
  assert.equal(followFlight({ size: 0.9 }, memory, "size"), undefined);
});

test("false reactions to an unreleased grip survive without traffic or shifted support", () => {
  for (const example of [
    { clip: 1, frame: 350, holder: 9, id: 3, variant: "direct" },
    { clip: 5, frame: 71, holder: 10, id: 6, variant: "turn" },
  ]) {
    const rows = heldApproach(example, true);
    assert.equal(rows.length, 2);
    for (const row of rows) {
      assert.equal(row.players, 2);
      assert.equal(row.contact, undefined);
      assert.equal(row.shift, undefined);
      assert.ok(row.combinedPairs > 0);
      assert.equal(row.sizeCut, example.id === 3 ? 0.7 : 1.7);
      assert.equal(row.combinedCut, example.id === 3 ? undefined : 1.7);
    }
  }
});
test("the combined decision needs consecutive views of wrist, disc and jersey", () => {
  const memory = {};
  for (const v of [
    { gap: 0.1, size: 0.6 },
    { gap: null, size: 0.7 },
    { gap: 0.2, size: 0.8 },
    { gap: 0.1, size: 0.9 },
  ]) {
    assert.equal(followFlight(v, memory, "combined"), undefined);
  }
  assert.ok(followFlight({ gap: 0.2, size: 1 }, memory, "combined"));
});
