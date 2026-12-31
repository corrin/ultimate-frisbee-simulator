import { aroundO11 } from "./lane-fixtures.js";
import { probeGrip } from "./hands.js";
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
  const a = run(start, aroundO11, engine);
  const orders = a.log.filter((row) => row.order);
  assert.equal(orders.length, 1);
  assert.equal(orders[0].captured, 1.3);
  assert.equal(orders[0].delivered, 1.5);
  assert.ok(orders[0].delivered < a.event.t);
});

test("D1 reacts to a visible reversal on the next upstream plant in either order", () => {
  const def = reactive("round", undefined, true);
  const turn = { ...aroundO11, moves: [...aroundO11.moves, [0.6, 2, 47, 18, "sprint"]] };
  const result = run(start, turn, def);
  const reversed = run(
    { ...start, players: start.players.toReversed() },
    turn,
    def,
  );
  assert.deepEqual(result.defense, reversed.defense);
  const decision = result.defense.find((r) => r.order);
  assert.equal(decision.captured, 0.8);
  assert.equal(decision.delivered, 1);
  assert.ok(
    decision.plant > decision.delivered && decision.plant < result.event.t,
  );
  assert.deepEqual(
    result.frames.slice(0, 14),
    run(start, turn, engine).frames.slice(0, 14),
  );
});

test("a cut behind a teammate cannot change D1's actions", () => {
  const players = run(start, play, engine).frames[0].players.filter((p) =>
    [1, 2, 3, 7].includes(p.id),
  );
  const d = players.find((p) => p.id === 1);
  Object.assign(
    players.find((p) => p.id === 3),
    { x: d.x + 2, y: d.y },
  );
  const trials = [1, -1].map((sign) => {
    const agent = reactive("round", undefined, true).reactions();
    for (let i = 0; i < 7; i++) {
      Object.assign(
        players.find((p) => p.id === 2),
        { x: d.x + 4, y: d.y + sign * [0, 0.2, 0.4, 0.2, 0, 0, 0][i] },
      );
      agent.sample(i / 10, players, { x: 50, y: 25, height: 1 });
    }
    return agent.defense;
  });
  assert.deepEqual(...trials);
  assert.ok(
    trials[0].every((row) => row.visual.jerseyX === null && !row.order),
  );
});

test("O2 can see the held grip without access to O7's future release time", () => {
  const viewer = probeGrip(reactive("round"));
  const now = run(start, play, viewer);
  const late = run(start, { ...play, pass: { ...play.pass, at: 1.6 } }, viewer);
  assert.deepEqual(
    now.log.filter((r) => r.delivered < play.pass.at),
    late.log.filter((r) => r.delivered < play.pass.at),
  );
  assert.equal(now.log[0].captured, 0);
  assert.equal(now.log[0].delivered, 0.2);
  assert.ok(now.log[0].order);
  assert.deepEqual(Object.keys(now.log[0].visual).sort(), ["disc", "jersey"]);
  const blocked = structuredClone(start);
  Object.assign(
    blocked.players.find((p) => p.id === 3),
    { x: 48.23, y: 23.4 },
  );
  for (const shape of ["round", "box"]) {
    const trace = run(blocked, plan, probeGrip(reactive(shape)));
    assert.equal(trace.log[0].visual.disc, false);
    assert.equal(trace.log[0].order, undefined);
    assert.ok(trace.log.find((r) => r.order).delivered > 0.2);
  }
});
