import { test } from "node:test";
import assert from "node:assert/strict";
import { accumulateSeparation } from "../upstream/disc/src/sim/move/Separation.ts";
import { lineup, separationControl, standing } from "./disc.js";
import { matchup } from "./spacing.js";
import { passage } from "./recording.js";
import play from "../examples/o6-contact.json" with { type: "json" };

test("the two O6 commands cover the first order divergence without a tracking feed", () => {
  const pair = matchup(
    passage({
      source: play.source,
      start: play.frame - 5,
      end: play.frame + 18,
    }),
  );
  assert.deepEqual(
    pair.map((r) => r.samples[0]),
    play.players,
  );
  assert.ok(pair.every((r) => r.cue.index * 12 > play.ticks));
  assert.deepEqual(
    pair.map(({ order, cue }) => ({
      ...order,
      targetX: cue.targetX,
      targetZ: cue.targetZ,
    })),
    play.orders,
  );
});

function correction(players) {
  const x = new Float64Array(2),
    z = new Float64Array(2);
  const count = accumulateSeparation(players, standing.dt, x, z);
  const i = players.findIndex((p) => p.id === play.receiver);
  return { count, x: x[i], y: z[i] };
}

test("O6 receives identical soft corrections from identical pre-contact states", () => {
  const runner = (create, players) =>
    create({ players }, true, (_, bodies) => bodies, play.receiver);
  const a = runner(separationControl, play.players),
    b = runner(separationControl, [...play.players].reverse());
  // Before first engagement the hard-only run exposes the positions entering separation.
  const c = runner(lineup, play.players);
  const receiver = (r) => r.read().find((p) => p.id === play.receiver);
  for (let tick = 1; tick <= play.ticks; tick++) {
    for (const team of [a, b, c]) {
      team.advance(play.orders, standing.dt);
      assert.deepEqual(team.takeHits(), []);
    }
    const bodies = c.present();
    const forward = correction(bodies),
      reverse = correction([...bodies].reverse());
    if (tick < play.ticks) {
      assert.equal(forward.count, 0);
      assert.equal(reverse.count, 0);
      assert.deepEqual(a.read(), b.read().reverse());
      assert.deepEqual(a.read(), c.read());
      continue;
    }
    assert.equal(forward.count, 1);
    assert.equal(reverse.count, 1);
    assert.ok(Math.hypot(forward.x, forward.y) > 0);
    for (const key of ["x", "y"]) {
      assert.equal(forward[key], reverse[key]);
      assert.ok(
        Math.abs(receiver(a)[key] - receiver(c)[key] - forward[key]) < 1e-12,
      );
      assert.ok(
        Math.abs(receiver(b)[key] - receiver(c)[key] - reverse[key]) < 1e-12,
      );
    }
  }
});
