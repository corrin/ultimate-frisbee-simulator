import assert from "node:assert/strict";
import { test } from "node:test";
import starts from "../examples/airborne-openings.json" with { type: "json" };
import checks from "../examples/airborne-checks.json" with { type: "json" };
import { passage } from "./recording.js";
import { openPass, readPass } from "./read-pass.js";
import { renderQuaternion } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { Quaternion } from "three";
import {
  airborneRequest,
  airForecast,
  airReview,
  laterMarks,
} from "./airborne.js";

function setup(clip, pass, frame) {
  const source = "2_" + clip;
  const start = starts.find(
    (s) => s.clip === clip && s.pass === pass && s.frame === frame,
  );
  const check = checks.find((c) => c.clip === clip && c.pass === pass);
  const incoming = passage({
    source,
    start: frame - 2,
    end: frame,
    velocities: true,
  });
  const request = airborneRequest(incoming);
  const reference = passage({
    source,
    start: frame,
    end: check.tag,
    velocities: true,
  });
  return { start, check, incoming, request, reference };
}

test("all four airborne passes use only three positions per runner and withhold uncertain pairs", () => {
  assert.equal(starts.length, 33);
  assert.equal(checks.length, 4);
  for (const entry of starts) {
    const { start, check, incoming, request, reference } = setup(
      entry.clip,
      entry.pass,
      entry.frame,
    );
    const targets = laterMarks(start, check);
    assert.ok(
      targets.length > 0 &&
        targets.every((p) => p.t > 0 && p.video > entry.through),
    );
    const count = targets.length;
    for (const { disc } of Object.values(start.fits)) {
      const trial = airForecast(disc, targets, 1 / 120);
      assert.equal(trial.cameraPairs, count);
      assert.equal(
        Number.isFinite(trial.cameraRMS),
        trial.cameraGround == null,
      );
    }
    assert.equal(request.players.length, 14);
    for (const f of incoming) {
      f.holder = 999;
      for (const p of f.players) {
        p.vx = NaN;
        p.vy = NaN;
      }
    }
    assert.deepEqual(airborneRequest(incoming), request);
    for (const p of request.players) {
      assert.deepEqual(Object.keys(p).sort(), [
        "id",
        "team",
        "vx",
        "vy",
        "x",
        "y",
      ]);
      assert.ok([p.vx, p.vy].every(Number.isFinite));
      assert.equal(p.x, reference[0].players.find((q) => q.id === p.id).x);
    }
    assert.throws(() => airborneRequest([...incoming, reference[1]]), /three/);
    incoming[0].players.pop();
    assert.throws(() => airborneRequest(incoming), /player/);
    assert.throws(
      () =>
        laterMarks(start, { ...check, from: { [start.frame]: entry.through } }),
      /later/,
    );
  }
});

test("D8 and O14 stop the play before a cue even when O11 cannot reach sprint speed", async () => {
  const { start, check, request, reference } = setup(5, 1, 20);
  const result = await readPass(openPass(request, start.fits.forehand.disc), {
    duration: 0.2,
  });
  assert.equal(result.history.length, 1);
  assert.deepEqual(result.contact.ids, [8, 14]);
  assert.equal(result.decisions.length, 0);
  const { metrics, rows, runners } = airReview(
    result,
    reference,
    request,
    check.receiver,
  );
  assert.equal(rows.length, 0);
  assert.equal(metrics.status, "contact");
  assert.equal(metrics.path, undefined);
  assert.equal(metrics.matchedRequest, false);
  const missed = runners.filter((p) => p.speedMiss > 0.01);
  assert.equal(missed.length, 1);
  assert.equal(missed[0].id, 11);
  assert.ok(Math.abs(metrics.maxMiss - 0.129) < 0.001);
});

test("the second pass stops for a possible touch without giving O6 possession", async () => {
  const { start, request, reference, check } = setup(5, 2, 68);
  const flight = start.fits.forehand.disc;
  const result = await readPass(openPass(request, flight), {
    duration: 0.3,
    dt: 1 / 240,
    policy: "left",
  });
  const { metrics, runners, rows } = airReview(
    result,
    reference,
    request,
    check.receiver,
  );
  assert.equal(metrics.status, "touch review");
  assert.deepEqual(result.touch.ids, [6]);
  assert.ok(result.touch.t > 0.1 && result.touch.t < 0.2);
  assert.ok(runners.every((p) => p.speedMiss <= 0.01 && p.startOffset <= 0.01));
  assert.ok(rows.every((p) => p.t < result.touch.t));
  assert.equal(rows.length, 28);
  assert.equal(result.decisions.length, 14);
  for (const d of result.decisions) {
    assert.equal(d.captured, 0);
    assert.equal(d.delivered, 0.1);
    assert.deepEqual(Object.keys(d.visual), ["disc"]);
    assert.deepEqual(d.audible, []);
  }
  const other = structuredClone(reference);
  other[1].players[0].x += 10;
  assert.notEqual(
    airReview(result, other, request, check.receiver).metrics.path,
    metrics.path,
  );
  assert.deepEqual(result.history[0].disc, flight.position);
});

test("O6's left shin turns before a reach and ends scoring on both clocks", async () => {
  const { start, request, reference, check } = setup(5, 2, 66);
  for (const [hz, tick] of [[120, 26], [240, 50]]) {
    const play = await readPass(openPass(request, start.fits.forehand.disc), {
      policy: "left", duration: 0.4, dt: 1 / hz,
    });
    const { metrics, rows } = airReview(play, reference, request, check.receiver);
    assert.equal(play.touch, undefined);
    assert.equal(play.contact, undefined);
    assert.equal(metrics.status, "joint");
    assert.equal(metrics.support, 6);
    assert.equal(metrics.joint, "shin_L");
    assert.ok(metrics.stepAngle > Math.PI / 2 && metrics.stepAngle < 1.7);
    assert.equal(metrics.stopped, tick / hz);
    assert.equal(metrics.through, 0.2);
    assert.equal(rows.length, 42);
    assert.ok(play.decisions.every((d) => d.delivered < metrics.stopped));
  }
});

test("O6 coasting into a possible touch ends scoring before the next exposure", async () => {
  const { start, request, reference, check } = setup(5, 2, 66);
  const world = openPass(request, start.fits.forehand.disc);
  const play = await readPass(world, {
    duration: 0.4,
    policy: "coast",
    inspectSurfaces: [6],
    bake: true,
  });
  assert.deepEqual(play.touch, { t: 45 / 120, ids: [6] });
  for (const [i, frame] of play.history.entries()) {
    const pose = play.surfaces[i].disc;
    assert.deepEqual(
      frame.rim,
      renderQuaternion({ orient: pose }, new Quaternion()).toArray(),
    );
  }
  const scored = airReview(play, reference, request, check.receiver);
  assert.equal(scored.metrics.through, 0.3);
  assert.equal(scored.rows.length, 56);
  assert.equal(scored.metrics.stopped, play.touch.t);
  assert.ok(play.decisions.every((d) => d.delivered < play.touch.t));
  const atExposure = { ...play, touch: { t: 0.3, ids: [6] } };
  const boundary = airReview(atExposure, reference, request, check.receiver);
  assert.equal(boundary.metrics.through, 0.2);
  assert.equal(boundary.rows.length, 42);
  const landing = { ...play, touch: undefined, ground: 0.3 };
  assert.equal(
    airReview(landing, reference, request, check.receiver).metrics.through,
    0.2,
  );
});

test("D8 and O14 intersect on entry despite separate collision circles", async () => {
  const { start, request } = setup(5, 1, 21);
  const world = openPass(request, start.fits.forehand.disc);
  world.start.players = world.start.players.filter(
    (p) => p.id === 8 || p.id === 14,
  );
  const play = await readPass(world, { duration: 0, inspectSurfaces: [8, 14] });
  assert.deepEqual(play.contact, {
    t: 0,
    kind: "Body intersection",
    ids: [8, 14],
  });
  assert.deepEqual(play.decisions, []);
  const [a, b] = play.history[0].players;
  const gap =
    Math.hypot(a.x - b.x, a.y - b.y) -
    play.surfaces[0].bodies.reduce((sum, p) => sum + p.radius, 0);
  assert.ok(gap > 0.017 && gap < 0.018);
});
