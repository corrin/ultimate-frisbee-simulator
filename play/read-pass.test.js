import { test } from "node:test";
import assert from "node:assert/strict";
import { group } from "d3";
import { passage } from "./recording.js";
import { positionFrame } from "./approach-vector.js";
import { openPass, readPass } from "./read-pass.js";
import { scoreRead } from "./read-score.js";
import starts from "../examples/clip5-airborne.json" with { type: "json" };
import early from "../examples/early-openings.json" with { type: "json" };
import { checkLeft } from "./read-player.js";

const frames = passage({ source: "2_5", start: 25, end: 37, velocities: true });
const incoming = positionFrame(
  passage({ source: "2_5", start: 23, end: 25 }),
  2,
);
const { forehand, backhand } = starts;

test("the camera start has no later observations, score fields or intended receiver", () => {
  for (const flight of Object.values(starts))
    assert.deepEqual(Object.keys(flight), [
      "position",
      "velocity",
      "orient",
      "omega",
    ]);
  const copy = structuredClone(incoming);
  copy.holder = 10;
  copy.players.reverse();
  for (const p of copy.players) p.selected = true;
  assert.deepEqual(
    openPass(copy, { ...forehand, receiver: 9 }),
    openPass(incoming, forehand),
  );
  delete copy.players[2].vx;
  assert.throws(() => openPass(copy, forehand), /opening/);
  assert.throws(
    () => openPass(incoming, { ...forehand, omega: [] }),
    /airborne/,
  );
});

test("all 14 read a camera pass with private delayed sightings and no future steering", async () => {
  const frames = passage({
    source: "2_5",
    start: 18,
    end: 20,
    velocities: true,
  });
  const incoming = positionFrame(
    passage({ source: "2_5", start: 16, end: 18 }),
    2,
  );
  const result = await readPass(openPass(incoming, early[18].forehand), {
    policy: "left",
    bake: true,
    duration: 0.2,
  });
  const { decisions, history, poses, ground, touch } = result;
  assert.equal(history.length, 15);
  assert.deepEqual(result.contact.ids, [8, 14]);
  assert.equal(result.contact.kind, "Body intersection");
  assert.equal(result.contact.t, 14 / 120);
  assert.equal(poses.length, history.length);
  assert.equal(poses[0].size, 14);
  assert.equal(ground, undefined);
  assert.equal(touch, undefined);
  const logs = group(decisions, (d) => d.id);
  assert.equal(logs.size, 14);
  for (const log of logs.values()) {
    const memory = {};
    assert.equal(log.length, 1);
    assert.ok(log.every((d) => d.delivered < result.contact.t));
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
  assert.ok(decisions.some((d) => d.visual.disc));
  assert.ok(decisions.some((d) => !d.visual.disc));
  const original = structuredClone(history);
  const later = structuredClone(frames);
  later[1].players[0].x += 10;
  const score = scoreRead(result, frames, incoming);
  assert.notEqual(score.metrics.path, scoreRead(result, later).metrics.path);
  assert.deepEqual(history, original);
  assert.ok(score.metrics.requestMiss < 1e-8);
  assert.ok(score.metrics.openingVelocity > 0.5);
  for (const p of history[0].players) {
    const expected = incoming.players.find((r) => r.id === p.id);
    assert.ok(Math.hypot(p.vx - expected.vx, p.vy - expected.vy) < 1e-8);
    assert.ok(Math.hypot(p.x - expected.x, p.y - expected.y) < 1e-8);
  }
  assert.equal(score.rows.length, 2 * 14);
  const disputed = structuredClone(frames);
  disputed[2].players[0].x += 10;
  assert.deepEqual(score, scoreRead(result, disputed, incoming));
});

test("D8 and O14 stop further observations on the frame 25 start", async () => {
  for (const [hz, tick] of [
    [120, 25],
    [240, 51],
  ]) {
    const trial = await readPass(openPass(incoming, forehand), { dt: 1 / hz });
    assert.deepEqual(trial.contact, {
      kind: "Body intersection",
      ids: [8, 14],
      t: tick * (1 / hz),
    });
    assert.equal(trial.history.length, tick + 1);
    assert.equal(trial.decisions.length, 14 * 3);
    assert.ok(trial.decisions.every((d) => d.delivered < trial.contact.t));
    const { metrics, rows } = scoreRead(trial, frames, incoming);
    assert.ok(rows.every((r) => r.t < trial.contact.t));
    assert.equal(rows.length, 14 * 3);
    assert.ok(metrics.path > 0 && metrics.o10Position > 0 && metrics.gap > 0);
  }
});

test("isolated D9 sees a changed pass before a blind O10 can react", async () => {
  const pair = (flight) => {
    const opening = openPass(incoming, flight);
    opening.start.players = opening.start.players.filter((p) =>
      [9, 10].includes(p.id),
    );
    return readPass(opening, { duration: 0.25 });
  };
  const a = await pair(forehand);
  const b = await pair(backhand);
  const log = (r, id) => r.decisions.filter((d) => d.id === id);
  assert.ok(log(a, 10).length > 1 && log(a, 10).every((d) => !d.visual.disc));
  assert.deepEqual(log(a, 10), log(b, 10));
  assert.notDeepEqual(log(a, 9), log(b, 9));
  assert.deepEqual(
    a.history.slice(0, 13).map((f) => f.players),
    b.history.slice(0, 13).map((f) => f.players),
  );
});

test("D9 enters on the same stride and waits for a resolved approach at either rate", async () => {
  const opening = openPass(incoming, forehand);
  opening.start.players = opening.start.players.filter((p) => p.id === 9);
  const runs = [];
  for (const hz of [120, 240]) {
    const result = await readPass(opening, { policy: "left", dt: 1 / hz });
    const [a, b] = result.decisions;
    assert.ok(a.visual.disc && b.visual.disc);
    assert.equal(b.delivered, 0.15);
    assert.equal(b.action.move, "continue");
    const first = result.decisions.find((d) => d.action.reach);
    assert.ok(first);
    runs.push({
      initial: a.visual,
      first: first.delivered,
      path: result.history,
    });
  }
  assert.deepEqual(runs[0].initial, runs[1].initial);
  assert.equal(runs[0].first, 0.55);
  assert.equal(runs[0].first, runs[1].first);
  for (const [i, f] of runs[0].path.entries()) {
    const p = f.players[0],
      q = runs[1].path[i * 2].players[0];
    assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 0.1);
  }
});

test("a player in the path stops the flight for review without granting control", async () => {
  const p = incoming.players.find((p) => p.id === 10);
  const opening = openPass(incoming, {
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
  const opening = openPass(incoming, {
    ...forehand,
    position: [80, 0.08, 32],
    velocity: [4, -4, 0],
  });
  const result = await readPass(opening);
  assert.ok(result.ground >= 0 && result.ground < 0.1);
  assert.deepEqual(result.decisions, []);
  assert.equal(result.history.at(-1).t, result.ground);
});
