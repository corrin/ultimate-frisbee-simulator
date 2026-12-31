import { test } from "node:test";
import assert from "node:assert/strict";
import { lineup, standing } from "./disc.js";
import { executeSlice } from "./execute-slice.js";
import { scriptSlice } from "./motion.js";
import { passage } from "./recording.js";
import { armMotion, observeThrows } from "./possession-pass.js";
import { motionReplay } from "./motion-replay.js";
import { requestPivot } from "./handler-pivot.js";
import { readFileSync } from "node:fs";
import { autoType, csvParse } from "d3";

// Isolate O6 from the opening mark in Q2 clip 5.
function opening(arrival) {
  const team = lineup(
    {
      holder: 6,
      players: [{ id: 6, team: 0, x: 66.32, y: 30.97, facing: Math.PI / 2 }],
    },
    arrival,
  );
  team.advance([{ id: 6, mode: "idle" }], standing.dt);
  return team;
}

const footage = passage({ source: "2_5", start: 0, velocities: true });
const play = (pivot, options = {}) =>
  motionReplay(footage, {
    clip: 5,
    first: 0,
    last: 37,
    start: "history",
    script: "sprint",
    throws: "forehand",
    pivot,
    ...options,
  });

test("O6's step cannot start early or alter an earlier slice", () => {
  const early = play("early");
  const turn = play("turn");
  assert.deepEqual(early.states.slice(0, 8 * 14), turn.states.slice(0, 8 * 14));
  assert.notEqual(
    early.samples.get(8).find((p) => p.id === 6).simY,
    turn.samples.get(8).find((p) => p.id === 6).simY,
  );
  assert.equal(early.passes[0].blocked, "Review animated pivot");
  assert.equal(turn.passes[0].blocked, "Travel");
  assert.deepEqual(early.passes[0].path, []);
  assert.deepEqual(turn.passes[0].path, []);
  assert.deepEqual(
    play("early", { first: 7, last: 14 }).states,
    early.states.slice(7 * 14, 15 * 14),
  );
  assert.deepEqual(play("turn", { last: 0 }).states, turn.states.slice(0, 14));
  assert.equal(early.samples.get(15).find((p) => p.id === 6).gripX, undefined);
  assert.deepEqual(structuredClone(early.plan), early.plan);
  assert.throws(() => play("early", { clip: 2 }), /clip 5/);
  assert.throws(() => play("early", { throws: "tags" }), /clip 5/);
});

test("incomplete pivot instructions cannot advance the thrower", () => {
  const plan = scriptSlice(footage, 0, 37, "sprint", [14], "stride");
  assert.throws(() => requestPivot(plan, "missing"), /Expected/);
  requestPivot(plan, "early");
  const order = plan.events.find((e) => e.at === 7);
  for (const bad of [
    { targetX: 1 },
    { faceX: 1 },
    { targetX: 66.5, targetZ: 31, desiredSpeed: -1 },
  ]) {
    order.stance = bad;
    assert.throws(() => executeSlice(plan), /Invalid pivot request/);
  }
});

test("the viewer reproduces O6's recorded pivot comparisons and suppresses unsupported flight", () => {
  const all = csvParse(readFileSync("reports/pivot.csv", "utf8"), autoType);
  assert.equal(all.length, 384);
  for (const r of all) if (r.blocked) assert.ok(!r.firstEvent && !r.exitSpeed);
  const primary = all.filter(
    (r) =>
      r.frame === 14 &&
      r.warm &&
      r.swing &&
      r.choice !== "still" &&
      r.script === "sprint",
  );
  assert.equal(primary.length, 14);
  for (const r of primary) {
    const replay = play(r.choice, { throws: r.type });
    const s = replay.samples.get(14).find((p) => p.id === 6);
    for (const k of [
      "drift",
      "gripHeight",
      "firstRigLoss",
      "carryAt",
      "carryGap",
      "handSpeed",
      "heldUp",
    ])
      assert.equal(s[k] ?? null, r[k]);
    const [shot] = replay.passes;
    assert.equal(shot.blocked ?? null, r.blocked);
    assert.equal(shot.event?.kind ?? null, r.firstEvent);
    if (shot.blocked) assert.equal(shot.path.length, 0);
  }
});
const pivot = {
  id: 6,
  mode: "pivot",
  faceX: 1,
  faceZ: 0,
  targetX: 66.5,
  targetZ: 31.3,
};

test("O6 reaches the release pose but cannot launch from either carry", () => {
  const source = passage({ source: "2_5", velocities: true, start: 0 });
  for (const frame of [13, 14, 15]) {
    const plan = scriptSlice(source, 0, 37, "sprint", [frame], "stride");
    let actor;
    const motion = armMotion(6, "forehand", frame);
    const trace = observeThrows((time, animator) => {
      actor = animator.get(6);
      motion(time, animator);
    });
    const { attempts } = executeSlice({ ...plan, end: frame }, trace);
    assert.equal(actor.throwing.relT, 0.075);
    assert.equal(attempts[0].blocked, "Review carry transition");
    assert.ok(!trace.grips.has(frame));
    assert.ok(trace.held.at(-1).carryFault.gap > 0.13);

    const still = scriptSlice(source, 0, 37, "sprint", [frame], "rest");
    const stationary = observeThrows(motion);
    const control = executeSlice({ ...still, end: frame }, stationary);
    assert.equal(control.attempts[0].blocked, "Hand through disc");
    assert.ok(!stationary.grips.has(frame));
    assert.equal(stationary.held.at(-1).gripFault.kind, "Hand through disc");
    assert.equal(stationary.held.at(-1).carryFault, undefined);
  }
  assert.throws(() => armMotion(6, "backhand", 2), /No time/);
});

test("the arrival adapter passes the native O6 pivot to Locomotion unchanged", () => {
  const native = opening(false),
    lane = opening(true);
  const start = lane.pivot(6);
  for (let i = 1; i < 168; i++) {
    for (const team of [native, lane]) team.advance([pivot], standing.dt);
    assert.deepEqual(lane.read(), native.read());
    assert.equal(lane.releaseBlock(6, start), undefined);
  }
  assert.deepEqual(lane.pivot(6), start);
  assert.ok(lane.read()[0].y > 31.2);
  assert.equal(lane.releaseBlock(6, { x: NaN, z: start.z }), "Invalid pivot");
});

test("O6 loses ground support one tick before dragging the pivot", () => {
  for (const arrival of [false, true]) {
    const team = opening(arrival);
    const lock = team.pivot(6);
    const attempt = { ...pivot, targetZ: 32 };
    for (let tick = 2; tick < 52; tick++) team.advance([attempt], standing.dt);
    assert.equal(team.releaseBlock(6, lock), undefined);
    team.advance([attempt], standing.dt);
    assert.deepEqual(team.pivot(6), lock);
    assert.equal(team.releaseBlock(6, lock), "Review airborne pivot");
    team.replayPivot(6);
    assert.equal(team.releaseBlock(6, lock), "Review airborne pivot");
    team.advance([attempt], standing.dt);
    const shift = team.pivot(6);
    assert.ok(Math.hypot(shift.x - lock.x, shift.z - lock.z) < 0.005);
    assert.notDeepEqual(shift, lock);
    team.replayPivot(6);
    assert.equal(team.releaseBlock(6, lock), "Travel");
    assert.equal(team.releaseBlock(6, shift), "Travel");
    team.release(6);
    assert.equal(team.releaseBlock(6, shift), "Unavailable thrower");
    team.advance([{ id: 6, mode: "idle" }], standing.dt);
    team.replayPivot(6);
    for (let tick = 0; tick < 120; tick++)
      team.advance([{ id: 6, mode: "idle" }], standing.dt);
    assert.equal(team.releaseBlock(6, team.pivot(6)), undefined);
  }
});
