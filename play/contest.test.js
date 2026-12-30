import { aroundO11, assisted } from "./lane-fixtures.js";
import prefix from "../examples/lead-in.json" with { type: "json" };
import { gripRelease, gripStops, withGrip } from "./hands.js";
import { defenses } from "./cover-order.js";
import { pacedLane } from "./pace-orders.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  capturePass,
  contest,
  catchSeeds,
  retrySensitive,
  possessionReview,
} from "./contest.js";
import { standing, settled, lineup } from "./disc.js";
import { score } from "./score.js";
import { passage } from "./recording.js";
import { cover, run, withLeadIn } from "./run.js";
import play from "../examples/lane.json" with { type: "json" };

const start = passage(play)[0];
const pass = (delay) => capturePass(start, cover(play, delay), assisted);

test("O2's stop request improves the recorded lane without moving the other runners", () => {
  const ref = passage(play);
  const base = run(start, aroundO11, standing);
  const result = run(start, aroundO11, settled);
  const grade = score(ref, result);
  assert.ok(grade.consistent && grade.flagged);
  assert.ok(Math.abs(grade.predicted - grade.observed) < 0.03);
  assert.ok(grade.rows.find((p) => p.id === 2).p95 < 1);
  assert.deepEqual(result.plants, []);
  for (const [i, f] of result.frames.entries()) {
    const others = (frame) => frame.players.filter((p) => p.id !== 2);
    assert.deepEqual(others(f), others(base.frames[i]));
  }
  const trace = capturePass(start, aroundO11, settled);
  assert.equal(contest(trace, 394065380).t, result.event.t);
  const poseFrames = [];
  const replay = run(start, aroundO11, {
    ...settled,
    lineup: (s) =>
      settled.lineup(s, (t, players) => {
        poseFrames.push({ t, x: players.find((p) => p.id === 2).pos.x });
      }),
  });
  assert.deepEqual(replay, result);
  for (const f of result.frames)
    assert.equal(
      poseFrames.find((p) => p.t === f.t).x,
      f.players.find((p) => p.id === 2).x,
    );
});

test("stopping O2 removes receiver shifts but exposes contact in eleven cover runs", () => {
  const runs = Array.from({ length: 18 }, (_, i) =>
    run(start, cover(aroundO11, i / 10), settled),
  );
  assert.equal(runs.filter((r) => r.review).length, 11);
  assert.equal(
    runs.flatMap((r) => r.plants).filter((p) => p.id === 2 && p.shift > 0)
      .length,
    0,
  );
});

test("a catch or drop at midfield leaves the original first reach and contact history intact", () => {
  const trace = capturePass(start, aroundO11);
  const catchTrial = contest(trace, 394065380);
  assert.equal(catchTrial.holder, 2);
  assert.equal(catchTrial.outcome, "completion");
  assert.equal(catchTrial.t, run(start, aroundO11, standing).event.t);
  const dead = structuredClone(trace);
  dead.samples.find((s) => s.t === catchTrial.t).disc.ground = true;
  const stopped = contest(dead, catchTrial.seed);
  assert.equal(stopped.t, catchTrial.t);
  assert.equal(stopped.holder, null);
  assert.notEqual(stopped.outcome, "completion");
  assert.ok(stopped.rolls.every((roll) => roll.t < stopped.t));
  assert.equal(contest(trace, 265429018).outcome, "drop");
  assert.equal(trace.impacts.length, 0);
  assert.ok(trace.samples.at(-1).disc.ground);
  assert.throws(
    () => capturePass({ ...start, players: start.players.slice(1) }, play),
    /roster/,
  );
});

test("with spacing assistance a late collision changes upstream block and drop rulings without clearing review", () => {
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

test("with spacing assistance changing only retry timing changes the resolution of the same 13.8 s switch", () => {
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

test("a lane throw is attempted once and cannot precede a supported pivot", () => {
  const early = { ...play, pass: { ...play.pass, at: 0 } };
  const trace = capturePass(start, early, settled);
  assert.equal(trace.attempt.blocked, "No established pivot");
  assert.equal(trace.releaseTime, undefined);
  assert.equal(trace.samples.length, 0);
  const result = contest(trace, catchSeeds(1)[0]);
  assert.equal(result.holder, start.holder);
  assert.equal(result.outcome, "Failed release");
  assert.deepEqual(result.rolls, []);
});

test("the throw order cannot alter the approach or assign a catch", () => {
  const other = { ...play, pass: { ...play.pass, at: 1.4, aim: [49, 25] } };
  const first = run(start, play, settled),
    second = run(start, other, settled);
  assert.deepEqual(first.frames.slice(0, 12), second.frames.slice(0, 12));
  assert.ok(first.attempt.pivot);
  assert.equal(first.releaseTime, play.pass.at);
  assert.ok(Math.abs(second.releaseTime - other.pass.at) < 1e-9);
  const trace = capturePass(start, play, settled);
  assert.ok(catchSeeds(256).some((seed) => contest(trace, seed).holder !== 2));
});

test("the same D1 reach can become a block or O2 completion before any contact", () => {
  const plan = cover(pacedLane(passage(play), aroundO11), 0.5);
  for (const players of [start.players, start.players.toReversed()]) {
    const trace = capturePass({ ...start, players }, plan, gripRelease);
    const native = contest(trace, 274050053);
    const slower = contest(trace, native.seed, { stride: 4 });
    assert.equal(native.outcome, "block");
    assert.equal(slower.outcome, "completion");
    assert.equal(slower.holder, 2);
    assert.deepEqual(native.rolls[0], slower.rolls[0]);
    assert.ok(trace.firstCutExit > plan.pass.at && trace.firstCutExit < native.t);
    assert.equal(possessionReview(trace, slower, plan.pass.at), "disc angle jumps at release");
    assert.equal(possessionReview(trace, native), "cut impulse");
    assert.equal(possessionReview(trace, slower), "cut impulse");
    assert.equal(retrySensitive(trace, native), true);
  }
});
test("the heading challenger keeps the grip and flight while changing the defence", () => {
  const champion = capturePass(start, play, gripRelease);
  const challenger = capturePass(start, play, withGrip(defenses.heading));
  assert.deepEqual(
    champion.samples.map((s) => s.disc),
    challenger.samples.map((s) => s.disc),
  );
  const paths = (trace) =>
    trace.samples.map((s) => s.players.filter((p) => p.team === 1));
  assert.notDeepEqual(paths(champion), paths(challenger));
  assert.equal(retrySensitive(champion, contest(champion, 394065380)), false);
});

test("D10 keeps the loaded foot anchored solo and before the O3 contact", () => {
  const initial = passage({
    ...play,
    start: prefix.start,
    end: prefix.start,
  })[0];
  initial.t = (prefix.start - play.start) / 10;
  const player = initial.players.find((p) => p.id === 10);
  const team = lineup({ players: [player] }, true);
  const [, id, targetX, targetZ, mode] = prefix.moves.find((m) => m[1] === 10);
  assert.deepEqual(play.moves.find((m) => m[1] === 10).slice(1), [
    id,
    targetX,
    targetZ,
    mode,
  ]);
  for (let tick = 0; tick < 296; tick++)
    team.advance([{ id, targetX, targetZ, mode }], settled.dt);
  const [plant] = team.takePlants();
  assert.equal(plant.previous, plant.foot);
  assert.equal(plant.shift, 0);
  const plan = withLeadIn(play, prefix);
  const moving = run(initial, plan, gripRelease);
  assert.equal(moving.plants.find((p) => p.id === 10).shift, plant.shift);
  assert.deepEqual(moving.event.ids, [3, 10]);
  const stops = run(initial, plan, gripStops);
  assert.ok(stops.frames[0].players.some((p) => p.speed > 0));
  assert.equal(stops.frames[0].t, 0);
  assert.equal(stops.releaseTime, play.pass.at);
  assert.equal(stops.review, undefined);
  assert.equal(stops.plants.filter((p) => p.shift > 0).length, 0);
});
