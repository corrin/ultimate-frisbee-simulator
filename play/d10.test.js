import test from "node:test";
import assert from "node:assert/strict";
import marks from "../examples/clip4-sites.json" with { type: "json" };
import { passage } from "./recording.js";
import { motionReplay } from "./motion-replay.js";
import { d10Approach } from "./d10.js";
import { executeSlice } from "./execute-slice.js";

const raw = passage({ source: "2_4", start: 0, velocities: true });
const trial = {
  clip: 4,
  first: 61,
  last: 71,
  start: "camera",
  script: "coast",
  throws: "tags",
};
const runner = (run, id = 10) => run.states.filter((p) => p.id === id);
const path = (run) =>
  run.states.map(({ frame, id, simX, simY, simVx, simVy }) => [
    frame,
    id,
    simX,
    simY,
    simVx,
    simVy,
  ]);

test("D10's camera start changes one prepared runner and keeps the recorded disagreement visible", () => {
  const base = motionReplay(raw, { ...trial, start: "restart" });
  const changed = motionReplay(raw, trial);
  assert.deepEqual(
    path(base)
      .slice(0, 14)
      .filter((r) => r[1] !== 10),
    path(changed)
      .slice(0, 14)
      .filter((r) => r[1] !== 10),
  );
  const [first, ...next] = runner(changed);
  assert.equal(first.vy, -2.91);
  assert.ok(first.simVy > 0 && first.requestMiss < 1e-9);
  assert.ok(next[0].capMotorGap < 0.2 && runner(base)[1].capMotorGap > 2.6);
  assert.equal(runner(changed)[5].capX, undefined);
  assert.equal(changed.contact, undefined);
  const vel = runner(
    motionReplay(raw, { ...trial, start: "cameraVelocity" }),
  )[0];
  const loc = runner(
    motionReplay(raw, { ...trial, start: "cameraPosition" }),
  )[0];
  assert.ok(vel.positionError < 1e-9 && vel.simVy > 0);
  assert.ok(loc.velocityError < 1e-9 && loc.capMotorGap < 1e-9);
});

test("coasting through a tag needs no future targets or tracking feedback", () => {
  const frames = structuredClone(raw);
  const sites = structuredClone(marks);
  for (const [i, row] of frames.entries()) {
    row.holder = 14;
    if (i <= 61) continue;
    for (const p of row.players) {
      p.x -= 20;
      p.y += 7;
      p.vx = -10;
    }
  }
  for (const row of sites) if (row.frame > 61) row.x += 9;
  const base = motionReplay(raw, trial);
  const withheld = motionReplay(frames, trial, sites);
  assert.deepEqual(withheld.plan, base.plan);
  assert.deepEqual(withheld.plan.events, []);
  assert.deepEqual(path(withheld), path(base));
  assert.notEqual(runner(withheld)[1].capMotorGap, runner(base)[1].capMotorGap);
  assert.throws(
    () =>
      executeSlice({
        ...withheld.plan,
        events: [{ at: 61, pivot: { holder: 1 } }],
      }),
    /free runners/,
  );
});

test("a player cannot start from someone else's film or a missing pair", () => {
  assert.equal(d10Approach(5, 61), undefined);
  for (const first of [57, 66, 67, 68, 69, 70, 71, 72])
    assert.equal(d10Approach(4, first), undefined);
  assert.ok(d10Approach(4, 73));
  for (const settings of [
    { first: 69 },
    { clip: 5 },
    { script: "history" },
    { start: "history" },
    { throws: "backhand" },
  ])
    assert.throws(
      () => motionReplay(raw, { ...trial, ...settings }),
      /D10|Invalid motion/,
    );
  assert.throws(
    () =>
      motionReplay(
        raw,
        trial,
        marks.filter((p) => p.frame !== 57),
      ),
    /D10/,
  );
});

test("the frame 65 velocity fits cannot grant D10 the requested speed or hide a close pass by player 9", () => {
  for (const start of ["five", "seven"]) {
    const run = motionReplay(raw, { ...trial, first: 65, start });
    const entry = runner(run)[0];
    assert.ok(entry.requestMiss > 6);
    assert.deepEqual(run.contact.ids, [9, 10]);
    assert.ok(run.contact.t <= 0.54);
  }
  const alternative = motionReplay(raw, { ...trial, first: 65 });
  assert.equal(alternative.contact, undefined);
});

test("the cap and the other thirteen positions are sufficient without exported velocities", () => {
  const request = { ...trial, start: "cameraHistory" };
  const before = motionReplay(raw, request);
  const alternative = structuredClone(raw);
  for (const [i, f] of alternative.entries())
    for (const p of f.players) {
      p.vx = 0;
      p.vy = 0;
      if (i > 61) {
        p.x -= 8;
        p.y += 4;
      }
    }
  const after = motionReplay(
    alternative,
    request,
    marks.filter((p) => p.frame <= 61),
  );
  assert.deepEqual(after.plan, before.plan);
  assert.deepEqual(path(after), path(before));
  for (const p of before.states.slice(0, 14)) {
    assert.equal(p.latestInputFrame, 61);
    assert.equal(p.requestSource, p.id === 10 ? "cap" : "position");
    assert.equal(p.approachSamples, p.id === 10 ? 5 : 3);
  }
  assert.ok(runner(before)[0].simVy > 4);
  const clip = { ...trial, first: 63, last: 73 };
  const fromTrack = motionReplay(raw, { ...clip, start: "positions" });
  assert.deepEqual(fromTrack.contact.ids, [9, 10]);
  assert.ok(runner(fromTrack)[0].requestMiss > 3.9);
  assert.equal(
    motionReplay(raw, { ...clip, start: "cameraHistory" }).contact,
    undefined,
  );
});
