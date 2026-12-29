import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { csvParse, autoType } from "d3";
import { passage } from "./recording.js";
import { motionReplay } from "./motion-replay.js";
import { replaySlice, scriptSlice } from "./motion.js";
import { executeSlice } from "./execute-slice.js";
import { approachFrame } from "./approach-vector.js";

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

test("a fit prepares all 14 at the slice boundary and keeps the source vectors for scoring", () => {
  for (const [start, length] of [
    ["five", 5],
    ["seven", 7],
  ]) {
    const options = { ...settings, first: 25, last: 25, start };
    const { states, plan } = motionReplay(frames, options);
    const prefix = structuredClone(frames.slice(0, 26));
    for (const f of prefix) f.players.reverse();
    for (const f of prefix.slice(0, 26 - length))
      for (const p of f.players) p.vx = 100;
    const shortened = motionReplay(prefix, options);
    assert.deepEqual(shortened.plan, plan);
    assert.equal(states.length, 14);
    for (const p of states) {
      assert.equal(p.approachSamples, length);
      assert.ok(p.positionError < 1e-9);
      const q = shortened.states.find((q) => q.id === p.id);
      assert.deepEqual(
        [p.requestVx, p.requestVy, p.simVx, p.simVy],
        [q.requestVx, q.requestVy, q.simVx, q.simVy],
      );
      assert.equal(q.motionError, null);
      assert.ok(Number.isFinite(p.motionError));
    }
    const cutter = states.find((p) => p.id === 10);
    assert.deepEqual([cutter.vx, cutter.vy], [5.67, 4.15]);
    assert.ok(cutter.motionError < 0.05 && cutter.sourceDifference > 0.6);
    const runner = states.find((p) => p.id === 9);
    assert.ok(runner.requestMiss > 0.1);
    const lead = motionReplay(frames, { ...options, first: 0, last: 0 });
    assert.ok(
      lead.states.every(
        (p) =>
          p.approachSamples === 1 &&
          p.requestVx === p.vx &&
          p.requestVy === p.vy,
      ),
    );
    delete prefix[23].players[0].vy;
    assert.throws(
      () => motionReplay(prefix, options),
      /Incomplete player approach/,
    );
  }
});

test("a changed observation only alters the same player's stride request", () => {
  const a = approachFrame(frames, 25, 5);
  const other = structuredClone(frames);
  other[24].players.find((p) => p.id === 10).vx += 0.8;
  const b = approachFrame(other, 25, 5);
  for (const p of a.players) {
    const q = b.players.find((q) => q.id === p.id);
    if (p.id === 10) assert.notEqual(p.vx, q.vx);
    else assert.deepEqual(p, q);
  }
  assert.throws(() => approachFrame(frames, 25, 3), /Invalid stride/);
});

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

test("two runners reproduce the contact change 5 ticks into clip 6 frame 62", () => {
  const track = input(6);
  const pair = (p) => [8, 12].includes(p.id);
  for (const choice of ["stride", "five", "seven"]) {
    const plan = scriptSlice(track, 62, 63, "history", [], choice);
    const team = executeSlice(plan).contact;
    plan.start.players = plan.start.players.filter(pair);
    plan.start.preparation.orders = plan.start.preparation.orders.filter(pair);
    for (const event of plan.events) {
      if (event.orders) event.orders = event.orders.filter(pair);
      if (event.pivot) event.pivot = {};
    }
    const { contact } = executeSlice(plan);
    assert.deepEqual(contact, team);
    if (choice === "seven") {
      assert.deepEqual(contact.ids, [8, 12]);
      assert.equal(contact.t, 5 / 120);
      assert.ok(contact.distance < 0.64);
    } else assert.equal(contact, undefined);
  }
});

test("an extreme fitted request does not grant the player that speed", () => {
  const shot = motionReplay(input(9), {
    ...settings,
    clip: 9,
    first: 192,
    last: 192,
    start: "seven",
  });
  const runner = shot.states.find((p) => p.id === 7);
  assert.ok(Math.hypot(runner.requestVx, runner.requestVy) > 16);
  assert.ok(Math.hypot(runner.simVx, runner.simVy) < 8);
  assert.ok(runner.requestMiss > 9);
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
