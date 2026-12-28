import { test } from "node:test";
import assert from "node:assert/strict";
import { overlap, control, laneSpace } from "./control.js";
import { settled } from "./disc.js";
import { capturePass } from "./contest.js";
import { cover } from "./run.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };
const start = passage(play)[0];

test("an O2 jump commits through landing despite repeated jump and brake orders", () => {
  const plan = {
    ...play,
    moves: [
      ...play.moves,
      [1.2, 2, 46.5, 25.5, "jump"],
      [1.4, 2, 43, 20, "jump"],
      [1.55, 2, 43, 20, "idle"],
    ],
  };
  const trace = capturePass(start, plan, settled);
  const bodies = trace.samples.map((s) => s.bodies.find((p) => p.id === 2));
  const up = bodies.filter((p) => p.air.airborne);
  const first = bodies.indexOf(up[0]);
  const land = bodies.indexOf(up.at(-1)) + 1;
  assert.ok(first > 0 && land < bodies.length);
  assert.equal(land - first, up.length);
  assert.ok(up.every((p) => p.state === "jump"));
  assert.ok(up[0].vel.y > 0 && up.at(-1).vel.y < 0);
  assert.ok(Math.hypot(up[0].vel.x, up[0].vel.z) > 0);
  for (let i = 1; i < up.length; i++) assert.ok(up[i].vel.y < up[i - 1].vel.y);
  assert.equal(bodies[land].state, "landing");
});

test("a recovery crossing between motor samples cannot disappear", () => {
  const p = (x, y) => ({ x, y, radius: 0.32 });
  assert.ok(overlap(p(-1, 0), p(0, 0), p(1, 0), p(0, 0)));
  assert.ok(!overlap(p(-1, 1), p(0, 0), p(1, 1), p(0, 0)));
});

test("control, a brief touch and overlapping reaches survive registration reversal", () => {
  for (const players of [start.players, start.players.toReversed()]) {
    const space = laneSpace();
    const trace = capturePass(
      { ...start, players },
      play,
      settled,
      space.sample,
    );
    assert.equal(control(trace, 0.05).holder, 2);
    assert.equal(control(trace, 0.15).kind, "brief touch");
    assert.ok(!space.flag);
    const defense = laneSpace();
    const contested = capturePass(
      { ...start, players },
      cover(play, 0.6),
      settled,
      defense.sample,
    );
    assert.equal(control(contested, 0.05).kind, "unresolved");
    assert.ok(defense.flag.t < control(contested, 0.05).t);
  }
});
