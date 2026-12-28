import { test } from "node:test";
import assert from "node:assert/strict";
import { capturePass, contest, catchSeeds } from "./contest.js";
import { standing } from "./disc.js";
import { passage } from "./recording.js";
import { cover, run } from "./run.js";
import play from "../examples/lane.json" with { type: "json" };

const start = passage(play)[0];
const pass = (delay) => capturePass(start, cover(play, delay));

test("a catch or drop at midfield leaves the original first reach and contact history intact", () => {
  const trace = capturePass(start, play);
  const catchTrial = contest(trace, 394065380);
  assert.equal(catchTrial.holder, 2);
  assert.equal(catchTrial.outcome, "completion");
  assert.equal(catchTrial.t, run(start, play, standing).event.t);
  assert.equal(contest(trace, 265429018).outcome, "drop");
  assert.equal(trace.impacts.length, 0);
  assert.ok(trace.samples.at(-1).disc.ground);
  assert.throws(
    () => capturePass({ ...start, players: start.players.slice(1) }, play),
    /roster/,
  );
});

test("a late collision changes upstream block and drop rulings without clearing review", () => {
  const trace = pass(0.8);
  const before = JSON.stringify(trace);
  const block = contest(pass(0.7), 116230672);
  assert.equal(block.outcome, "block");
  assert.equal(block.holder, null);
  const reset = contest(trace, 116230672);
  assert.equal(reset.call, "foul");
  assert.equal(reset.remedy, "back-to-thrower");
  assert.equal(reset.holder, 7);
  assert.equal(reset.phase, "CHECK");
  const interception = contest(trace, 132587762);
  assert.equal(interception.holder, 1);
  assert.equal(interception.outcome, "interception");
  assert.equal(JSON.stringify(trace), before);
  const strip = contest(pass(0.9), 265429018);
  assert.equal(strip.call, "strip");
  assert.equal(strip.phase, "CHECK");
  assert.equal(strip.holder, 2);
  for (const delay of [0.8, 0.9])
    assert.equal(
      run(start, cover(play, delay), standing).event.kind,
      "Review contact",
    );
});

test("changing only retry timing changes the resolution of the same 13.8 s switch", () => {
  const trace = pass(0.8);
  const seed = 274050053;
  const full = contest(trace, seed),
    sparse = contest(trace, seed, { stride: 4 });
  assert.deepEqual(full.rolls[0], sparse.rolls[0]);
  assert.equal(full.call, "foul");
  assert.equal(sparse.outcome, "completion");
  assert.equal(full.rolls.length, 5);
  assert.deepEqual(contest(trace, seed), full);
  assert.equal(new Set(catchSeeds(256)).size, 256);
});
