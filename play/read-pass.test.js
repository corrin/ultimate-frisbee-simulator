import { test } from "node:test";
import assert from "node:assert/strict";
import { csvParse, autoType, group } from "d3";
import { readFileSync } from "node:fs";
import { passage } from "./recording.js";
import { openPass, readPass } from "./read-pass.js";
import { scoreRead } from "./read-score.js";
import { inFlightStarts } from "./read-opening.js";
import { checkLeft } from "./read-player.js";

const frames = passage({ source: "2_5", start: 25, end: 37, velocities: true });
const { forehand, backhand } = inFlightStarts();

test("the camera start has no later observations, score fields or intended receiver", () => {
  const table = csvParse(
    readFileSync("reports/camera-flight.csv", "utf8"),
    autoType,
  );
  for (const row of table) {
    row.siteAtTag = 0;
    row.lateRMS = 0;
    if (row.scope !== "early") row.heading = 4;
  }
  assert.deepEqual(inFlightStarts(table), { forehand, backhand });
  const copy = structuredClone(frames[0]);
  copy.holder = 10;
  copy.players.reverse();
  for (const p of copy.players) p.selected = true;
  assert.deepEqual(
    openPass(copy, { ...forehand, receiver: 9 }),
    openPass(frames[0], forehand),
  );
  delete copy.players[2].vx;
  assert.throws(() => openPass(copy, forehand), /opening/);
  assert.throws(
    () => openPass(frames[0], { ...forehand, omega: [] }),
    /airborne/,
  );
});

test("all 14 read a camera pass with private delayed sightings and no future steering", async () => {
  const result = await readPass(openPass(frames[0], forehand), {
    policy: "left",
    bake: true,
  });
  const { decisions, history, poses, ground, touch } = result;
  assert.equal(history.length, 145);
  assert.equal(poses.length, history.length);
  assert.equal(poses[0].size, 14);
  assert.equal(ground, undefined);
  assert.equal(touch, undefined);
  const logs = group(decisions, (d) => d.id);
  assert.equal(logs.size, 14);
  for (const log of logs.values()) {
    const memory = {};
    assert.equal(log.length, 23);
    assert.equal(log[0].delivered, 0.1);
    for (const { action, visual, audible, delivered, captured } of log) {
      assert.ok(Math.abs(delivered - captured - 0.1) < 1e-10);
      assert.deepEqual(Object.keys(visual), ["disc"]);
      if (visual.disc)
        assert.deepEqual(Object.keys(visual.disc), ["x", "y", "span"]);
      assert.deepEqual(audible, []);
      assert.deepEqual(action, checkLeft(visual, audible, memory));
    }
  }
  assert.ok(logs.get(10).some((d) => d.action.move === "pursue"));
  const original = structuredClone(history);
  const later = structuredClone(frames);
  later.at(-1).players[0].x += 10;
  const score = scoreRead(result, frames);
  assert.notEqual(score.metrics.path, scoreRead(result, later).metrics.path);
  assert.deepEqual(history, original);
  assert.ok(score.metrics.openingVelocity < 0.1);
  assert.equal(score.rows.length, 13 * 14);
});

test("different flights cannot change a blind cutter's decisions until a visible difference arrives", async () => {
  const a = await readPass(openPass(frames[0], forehand), { duration: 0.25 });
  const b = await readPass(openPass(frames[0], backhand), { duration: 0.25 });
  const log = (r, id) => r.decisions.filter((d) => d.id === id);
  assert.ok(log(a, 10).length > 1 && log(a, 10).every((d) => !d.visual.disc));
  assert.deepEqual(log(a, 10), log(b, 10));
  assert.notDeepEqual(log(a, 12), log(b, 12));
  assert.deepEqual(
    a.history.slice(0, 13).map((f) => f.players),
    b.history.slice(0, 13).map((f) => f.players),
  );
});

test("a player in the path stops the flight for review without granting control", async () => {
  const p = frames[0].players.find((p) => p.id === 10);
  const opening = openPass(frames[0], {
    ...forehand,
    position: [p.x, 1.3, p.y],
  });
  const result = await readPass(opening);
  assert.deepEqual(result.touch, { ids: [10], t: 0 });
  assert.equal(result.history.length, 1);
  assert.deepEqual(result.decisions, []);
  assert.equal(result.history[0].holder, undefined);
});

test("a low pass stops at ground contact before a late response", async () => {
  const opening = openPass(frames[0], {
    ...forehand,
    position: [80, 0.08, 32],
    velocity: [4, -4, 0],
  });
  const result = await readPass(opening);
  assert.ok(result.ground >= 0 && result.ground < 0.1);
  assert.deepEqual(result.decisions, []);
  assert.equal(result.history.at(-1).t, result.ground);
});
