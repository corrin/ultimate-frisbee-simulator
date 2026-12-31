import { test } from "node:test";
import assert from "node:assert/strict";
import play from "../examples/d8-plant.json" with { type: "json" };
import plans from "../examples/whole-play.json" with { type: "json" };
import { openingLineup } from "./motion.js";
import { lineup } from "./disc.js";
import { cutOrder } from "./cut-orders.js";
import { referencePass } from "./rehearse.js";
import { comparison } from "./check-whole.js";
import { wholeScore } from "./whole-score.js";

test("D8 loses speed in one tick as the plant ends, even with nobody nearby", () => {
  for (const [hz, tick, change] of [[120, 32, 0.673325], [240, 62, 0.657410]]) {
    const { id, team, start: [x, y, vx, vy], cuts } = play.first;
    const { start } = openingLineup({ players: [{ id, team, x, y, vx, vy }] }, "stride3");
    const solo = lineup(start, true);
    for (let i = 0; i < tick; i++) {
      assert.deepEqual(solo.takeCutExits(), []);
      const [body] = solo.catchBodies();
      solo.advance([cutOrder(body, cuts[Math.floor(i * play.first.hz / hz)])], 1 / hz);
    }
    const exits = solo.takeCutExits();
    assert.equal(exits.length, 1);
    assert.equal(exits[0].id, id);
    assert.ok(Math.abs(exits[0].delta - change) < 1e-6);
    assert.deepEqual(solo.takeCutExits(), []);
  }
});

test("a closer D8 turn cannot earn credit through the cut impulse", async () => {
  const plan = structuredClone(plans.find((p) => p.clip === play.clip && p.number === play.number));
  assert.equal(plan.frame, play.frame);
  plan.orders[plan.orders.findIndex((p) => p.id === play.order.id)] = play.order;
  const { track, check } = comparison(plan);
  for (const [hz, tick, change] of [[120, 32, 0.649525], [240, 62, 0.632883]]) {
    const run = await referencePass(plan, { hz });
    assert.equal(run.shift.kind, "Cut impulse");
    assert.equal(run.shift.id, 8);
    assert.ok(Math.abs(run.shift.delta - change) < 1e-6);
    assert.equal(run.history.length, tick + 1);
    const { summary, ticks, exposures } = wholeScore(plan, check, track, run, hz);
    assert.equal(summary.stop, "Cut impulse");
    assert.equal(summary.ids, "8");
    assert.equal(ticks.length, tick);
    assert.equal(summary.through, run.history[tick - 1].t);
    assert.ok(exposures.every((p) => !p.shared || p.t < run.shift.t));
  }
});
