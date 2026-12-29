import test from "node:test";
import assert from "node:assert/strict";
import { passage, lineups } from "./recording.js";
import { replaySlice } from "./slice.js";

const frames = passage({ source: "2_3", start: 0, velocities: true });

test("selecting a later slice preserves every player's motion through a pivot change", () => {
  const full = replaySlice(frames, 240, 250, 192, true).states;
  const part = replaySlice(frames, 247, 249, 192, true).states;
  assert.deepEqual(part, full.slice(7 * 14, 10 * 14));
  assert.equal(part.length, 42);
  const o6 = part.find((r) => r.id === 6);
  assert.deepEqual([o6.vx, o6.vy], [-4.35, 4.13]);
  assert.ok(o6.simVx < -3 && o6.simVy > 1.6);
  assert.ok(o6.velocityError > 2.7 && o6.velocityError < 2.71);
});

test("clip-edge tracking estimates remain distinct from the motor's cold start", () => {
  const first = replaySlice(frames, 0, 0).states;
  assert.equal(first.length, 14);
  assert.deepEqual([first[0].vx, first[0].vy], [-0.26, 0.34]);
  assert.equal(first[0].simVx, 0);
  assert.equal(first[0].simVy, 0);
  assert.throws(() => replaySlice(frames, 1, 0), /bounds/);
  assert.throws(() => replaySlice(frames, 0, frames.length), /bounds/);
});

test("missing velocity on a single defender blocks the slice", () => {
  const rows = frames[0].players.map((p) => ({
    ...p,
    frame: 0,
    class: p.team ? "defense" : "offense",
  }));
  rows.find((p) => p.team).vy = null;
  assert.throws(() => lineups(rows, 0, 0, true), /velocity/);
  assert.throws(
    () => replaySlice(lineups(rows, 0, 0), 0, 0),
    /Missing slice state/,
  );
});

test("reference velocity never controls the motor", () => {
  const changed = structuredClone(frames);
  changed[43].players[0].vx += 10;
  const original = replaySlice(frames, 43, 45).states;
  const probe = replaySlice(changed, 43, 45).states;
  assert.notEqual(original[0].velocityError, probe[0].velocityError);
  assert.deepEqual(original.slice(14), probe.slice(14));
});
