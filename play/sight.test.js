import { test } from "node:test";
import assert from "node:assert/strict";
import { reactive, cutterSight } from "./sight.js";
import { passage } from "./recording.js";
import { run } from "./run.js";
import play from "../examples/lane.json" with { type: "json" };

const start = passage(play)[0];
const engine = reactive("round");
const screened = structuredClone(start);
Object.assign(
  screened.players.find((p) => p.id === 3),
  { x: 49.5, y: 25.25 },
);
const plan = { ...play, moves: play.moves.filter((m) => m[1] !== 3) };

test("a running cutter loses the disc behind O3 with O7 partly visible", () => {
  const { players, disc } = run(screened, plan, engine).frames[13];
  assert.ok(players.find((p) => p.id === 2).speed > 0);
  assert.deepEqual(cutterSight(players, disc), { disc: false, jersey: true });
  const clear = players.map((p) => (p.id === 3 ? { ...p, y: p.y + 2 } : p));
  assert.deepEqual(cutterSight(clear, disc), { disc: true, jersey: true });
});

test("hidden release timing cannot affect a cutter before visual delivery", () => {
  const frames = run(screened, plan, engine).frames;
  const { players, disc } = frames[13];
  const held = frames[12].disc;
  const clear = players.filter((p) => p.id !== 3);
  const early = engine.reactions(),
    late = engine.reactions(),
    control = engine.reactions();
  for (let i = 0; i < 5; i++) {
    const bodies = i < 2 ? players : clear;
    early.sample(i / 10, bodies, disc);
    late.sample(i / 10, bodies, held);
    control.sample(i / 10, clear, disc);
  }
  assert.deepEqual(early.log.slice(0, 2), late.log.slice(0, 2));
  assert.ok(late.log.every((row) => !row.order));
  assert.equal(early.log.find((row) => row.order).delivered, 0.4);
  assert.equal(control.log.find((row) => row.order).delivered, 0.2);
});

test("the lane issues a single cut after the first visible flight sample", () => {
  const a = run(start, play, engine);
  const orders = a.log.filter((row) => row.order);
  assert.equal(orders.length, 1);
  assert.equal(orders[0].captured, 1.3);
  assert.equal(orders[0].delivered, 1.5);
  assert.ok(orders[0].delivered < a.event.t);
});
