import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { csvParse, autoType } from "d3";
import { passage } from "./recording.js";
import { motionReplay } from "./motion-replay.js";
import { replaySlice, scriptSlice } from "./motion.js";
import { executeSlice } from "./execute-slice.js";

const input = (clip) =>
  passage({ source: "2_" + clip, start: 0, velocities: true });
const frames = input(5);
const settings = {
  clip: 5,
  first: 14,
  last: 37,
  start: "restart",
  script: "history",
  throws: "tags",
};
const rows = (name) =>
  csvParse(readFileSync("reports/" + name + ".csv", "utf8"), autoType);

test("all 14 strides are prepared from the first sample alone, including the tagged holder", () => {
  const { states, plan } = motionReplay(frames, settings);
  const one = motionReplay(frames.slice(0, 15), { ...settings, last: 14 });
  assert.deepEqual(plan.start, one.plan.start);
  assert.deepEqual(
    states.slice(0, 14).map((p) => p.simVx),
    one.states.map((p) => p.simVx),
  );
  assert.equal(one.states.length, 14);
  assert.equal(plan.start.preparation.orders.length, 14);
  assert.ok(states.slice(0, 14).every((p) => p.positionError < 1e-9));
  const holder = states.find((p) => p.id === 6);
  assert.ok(holder.simVy > 2.7 && holder.velocityError < 0.01);
  const altered = structuredClone(frames);
  altered[14].players.find((p) => p.id === 6).vy *= -1;
  const change = motionReplay(altered, settings).samples.get(14);
  const others = (a) => a.filter((p) => p.id !== 6);
  assert.ok(change.find((p) => p.id === 6).simVy < 0);
  assert.deepEqual(others(change), others(states.slice(0, 14)));
  const truncated = structuredClone(plan);
  truncated.start.preparation.orders.pop();
  assert.throws(() => executeSlice(truncated), /Missing stride preparation/);
});

test("the Q2/2 frame 252 request exceeds the simulated speed of O5", () => {
  const q = input(2);
  const shot = motionReplay(q, { ...settings, clip: 2, first: 252, last: 252 });
  const p = shot.states.find((s) => s.id === 5);
  assert.deepEqual([p.vx, p.vy], [-10.37, -6.11]);
  assert.ok(p.velocityError > 4.52 && p.velocityError < 4.53);
  assert.ok(p.positionError < 1e-9);
  assert.ok(Math.hypot(p.simVx, p.simVy) < 8);
  assert.deepEqual(
    JSON.parse(JSON.stringify(shot.plan)),
    scriptSlice(q, 252, 252, "history", [], "stride"),
  );
});

test("the viewer preserves continuity, free flights and pre-window contact", () => {
  const options = {
    ...settings,
    first: 0,
    last: 153,
    start: "history",
    throws: "forehand",
  };
  const full = motionReplay(frames, options);
  assert.equal(full.passes.length, 5);
  assert.ok(
    full.passes.every((p) => p.blocked || p.handoff.normalChange === 0),
  );
  const part = motionReplay(frames, { ...options, first: 21, last: 37 });
  assert.deepEqual(part.states, full.states.slice(21 * 14, 38 * 14));
  assert.deepEqual(part.passes, [full.passes[0]]);
  assert.ok(full.contact);
  const tail = motionReplay(frames, { ...options, first: 153 });
  assert.deepEqual(tail.contact, full.contact);
  const control = replaySlice(
    frames,
    0,
    153,
    0,
    "history",
    full.orders.map((p) => p.at),
    undefined,
    "stride",
  );
  assert.deepEqual(control.states, full.states);
  assert.throws(
    () => motionReplay(frames, { ...options, start: "restart" }),
    /recorded lead-in/,
  );
});

test("opening comparison includes every development start and retains the outliers", () => {
  const table = rows("slice-starts");
  const moving = table.filter((p) => p.opening === "stride");
  assert.equal(table.length, 30);
  assert.equal(
    moving.reduce((n, p) => n + p.windows, 0),
    1336,
  );
  assert.equal(
    moving.reduce((n, p) => n + p.affected, 0),
    151,
  );
  for (const row of moving) {
    const baseline = table.find(
      (p) => p.opening === "rest" && p.clip === row.clip,
    );
    assert.equal(row.players, 14 * row.windows);
    assert.ok(row.maxPosition < 1e-9);
    assert.ok(row.halfPosition < baseline.halfPosition);
    assert.ok(row.halfVelocity < baseline.halfVelocity);
  }
});
