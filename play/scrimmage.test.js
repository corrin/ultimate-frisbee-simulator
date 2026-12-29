import { test } from "node:test";
import assert from "node:assert/strict";
import { scrimmages } from "./ultimate-track.js";
import { motionReplay } from "./motion-replay.js";

const clips = [...scrimmages()];
const request = {
  hz: 15,
  first: 1,
  last: 7,
  start: "positions",
  script: "coast",
  throws: "tags",
};
function run(clip, settings = {}, frames = clip.frames) {
  return motionReplay(frames, { ...request, clip: clip.clip, ...settings });
}

test("each of 64 Nagoya possessions accepts a moving start at frame two and a single final frame", () => {
  let frames = 0,
    disputed = 0;
  for (const clip of clips) {
    const raw = clip.frames;
    const last = raw.length - 1;
    for (const f of raw) {
      frames++;
      if (f.excludedVelocity) disputed++;
      assert.ok(
        f.players.every((p) =>
          f.excludedVelocity
            ? p.vx === undefined && p.vy === undefined
            : [p.vx, p.vy].every(Number.isFinite),
        ),
      );
    }
    const trial = run(clip);
    assert.equal(trial.states.length, 7 * 14);
    assert.deepEqual(trial.plan.events, []);
    assert.deepEqual(trial.passes, []);
    assert.equal(trial.plan.start.holder, undefined);
    assert.equal(trial.plan.hz, 15);
    for (const p of trial.samples.get(1)) {
      assert.equal(p.latestInputFrame, 1);
      assert.equal(p.approachSamples, 2);
      const before = raw[0].players.find((q) => q.id === p.id);
      assert.ok(Math.abs(p.requestVx - 15 * (p.x - before.x)) < 1e-8);
      assert.ok(Math.abs(p.requestVy - 15 * (p.y - before.y)) < 1e-8);
      assert.ok(Number.isFinite(p.requestMiss));
    }
    for (const p of trial.states) {
      assert.equal(p.velocityError === null, !!raw[p.frame].excludedVelocity);
      assert.ok(Number.isFinite(p.positionError));
    }
    const end = run(clip, { first: last, last });
    assert.equal(end.states.length, 14);
    for (const p of end.states) {
      assert.equal(p.velocityError === null, !!raw[last].excludedVelocity);
      assert.equal(p.approachSamples, 3);
      assert.equal(p.positionVx, null);
      assert.ok(Number.isFinite(p.requestMiss));
    }
  }
  assert.equal(frames, 18036);
  assert.equal(disputed, 93);
});

test("Nagoya 2_1_2 keeps the contaminated opening velocity out of O1's free run", () => {
  const c = clips.find((k) => k.clip === "2_1_2");
  const trial = run(c);
  const player = trial.samples.get(1).find((p) => p.id === 1);
  assert.equal(player.velocityError, null);
  assert.equal(player.sourceDifference, null);
  assert.ok(
    Math.abs(player.requestVx - 0.15) < 1e-8 &&
      Math.abs(player.requestVy + 0.15) < 1e-8,
  );
  assert.ok(Math.abs(player.positionVx - 0.3) < 1e-8);
  assert.ok(player.requestMiss < 1e-8);
  const changed = structuredClone(c.frames.slice(0, 8));
  for (const frame of changed.slice(2)) {
    frame.holder = 14;
    for (const p of frame.players) {
      p.x += 20;
      if (p.vx != null) p.vx += 10;
    }
  }
  const second = run(c, {}, changed);
  assert.deepEqual(second.plan, trial.plan);
  for (const [i, p] of second.states.entries()) {
    const q = trial.states[i];
    assert.deepEqual(
      [p.simX, p.simY, p.simVx, p.simVy],
      [q.simX, q.simY, q.simVx, q.simVy],
    );
  }
  assert.notEqual(
    second.states.at(-1).positionError,
    trial.states.at(-1).positionError,
  );
  assert.throws(() => run(c, { start: "restart" }), /velocity/);
  assert.throws(() => run(c, { first: 0 }), /earlier frame/);
  const exportStart = run(c, { start: "restart", first: 3 });
  assert.ok(
    exportStart.samples
      .get(3)
      .every((p) => p.latestInputFrame === 5 && p.requestSource === "export"),
  );
});

test("a missing 15 Hz reference needs a documented reason and all starts require the native clock", () => {
  const c = clips.find((k) => k.clip === "1_1_1");
  const incomplete = structuredClone(c.frames.slice(0, 8));
  delete incomplete[1].players[0].vx;
  assert.throws(() => run(c, {}, incomplete), /slice state/);
  for (const bad of [
    { hz: 10 },
    { hz: 12 },
    { script: "history" },
    { start: "history" },
    { start: "camera" },
    { start: "five" },
    { throws: "forehand" },
  ])
    assert.throws(() => run(c, bad), /Invalid motion window/);
});
