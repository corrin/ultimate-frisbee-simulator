import { aroundO11 } from "./lane-fixtures.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import play from "../examples/lane.json" with { type: "json" };
import { control } from "./control.js";
import { heldPlane } from "./hands.js";
import { capturePass, contest, possessionReview } from "./contest.js";
import { RELEASE_REVIEW, standingReach } from "./disc.js";
import { motionReplay } from "./motion-replay.js";
import { passage } from "./recording.js";
import { releaseMark } from "./release-mark.js";

test("O6's held forehand stops for review even when the D5 mesh is disputed", () => {
  const frames = passage({ source: "2_5", start: 0, velocities: true });
  const { passes } = motionReplay(frames, {
    clip: 5,
    start: "history",
    script: "sprint",
    first: 0,
    last: 37,
    throws: "forehand",
  });
  const pass = passes[0];
  assert.equal(pass.event.kind, RELEASE_REVIEW);
  assert.deepEqual(pass.event.ids, [5]);
  assert.equal(pass.path.length, 2);
  assert.equal(pass.path.at(-1).t, pass.event.t);
  const { rows, start } = releaseMark(frames);
  assert.equal(start.foot, "L");
  assert.equal(start.interruptedAt, 94 / 120);
  assert.ok(start.footGap > 0.44);
  for (const hz of [120, 240]) {
    const shots = rows.filter(
      (s) => s.hz === hz && s.plane === "held" && s.type === "forehand",
    );
    const review = shots.find((s) => s.reach);
    assert.equal(review.tick, 5);
    assert.equal(review.reach, RELEASE_REVIEW);
    assert.ok(Math.abs(review.t - pass.event.t) < 1e-10);
    if (hz === 120)
      for (const key of ["x", "y", "height"])
        assert.equal(review[key], pass.event[key]);
    assert.deepEqual(
      shots.filter((s) => s.mesh).map((s) => s.tick),
      [8, 9, 10],
    );
    assert.ok(shots[9].gap < 0.17);
  }
});

test("independent O6 and D5 starts retain the measured speeds and expose uncertainty at the mark", () => {
  const frames = passage({ source: "2_5", start: 0, velocities: true });
  for (const origin of [7, 11]) {
    const pair = releaseMark(frames, "sprint", 14, origin, true, true);
    const team = releaseMark(frames, "sprint", 14, origin, true, false);
    assert.equal(pair.start.interruptedAt, undefined);
    assert.equal(pair.start.contact, undefined);
    assert.equal(pair.start.blocked, undefined);
    assert.ok(pair.start.worstVelocity < 1e-9);
    assert.equal(pair.rows[0].t, 1.4);
    assert.equal(
      pair.rows.some((p) => p.mesh),
      origin === 11,
    );
    assert.deepEqual(pair.rows, team.rows);
    if (origin === 7) assert.equal(team.start.players, "8/14");
    else {
      assert.equal(team.start.worstId, 9);
      assert.ok(team.start.worstVelocity > 0.96);
    }
  }
});

test("reaching the frame 11 sprint request cannot clear the mark or explain the replay", () => {
  const frames = passage({ source: "2_5", start: 0, velocities: true });
  for (const method of ["stride3", "lastStep", "positions"]) {
    const { start, rows } = releaseMark(
      frames,
      "sprint",
      14,
      11,
      true,
      false,
      method,
    );
    if (method === "lastStep") {
      assert.ok(Math.abs(start.interruptedAt - 1.15) < 1e-10);
      continue;
    }
    assert.equal(start.interruptedAt, undefined);
    assert.equal(start.contact, undefined);
    assert.equal(start.blocked, undefined);
    if (method === "stride3") assert.ok(start.worstRequest < 1e-9);
    else assert.ok(start.worstRequest > 0.42);
    assert.ok(start.handlerPositionError > 0.74);
    for (const hz of [120, 240]) {
      const held = rows.filter(
        (r) => r.hz === hz && r.type === "forehand" && r.plane === "held",
      );
      assert.equal(held.find((r) => r.reach).tick, 12);
      assert.equal(
        held.find((r) => r.mesh).tick,
        method === "positions" ? 14 : 15,
      );
    }
  }
});

test("the mark can obstruct a low release even when ineligible to catch", () => {
  const mark = { id: 5, team: 1, x: 0, y: 0, available: false, reach: 1 };
  const thrower = { ...mark, id: 6, team: 0, available: true };
  const disc = { x: 0.1, y: 0, height: 0.12 };
  for (const elapsed of [0, 1.3 - 1.2]) {
    assert.deepEqual(standingReach([mark, thrower], disc, thrower, elapsed), {
      kind: RELEASE_REVIEW,
      ids: [5],
    });
  }
  assert.equal(
    standingReach([mark, thrower], disc, thrower, 13 / 120),
    undefined,
  );
  assert.equal(standingReach([thrower], disc, thrower, 0), undefined);
  assert.equal(
    standingReach([mark], { ...disc, ground: true }, thrower, 0).kind,
    "Ground",
  );
});

test("a lane pass into D8 cannot generate a catch draw or later control", () => {
  const start = passage(play)[0];
  const pivot = start.players.find((p) => p.id === 7);
  const setup = {
    ...start,
    players: start.players.map((p) =>
      p.id === 8 ? { ...p, x: pivot.x - 1.8, y: pivot.y } : p,
    ),
  };
  const plan = {
    ...play,
    moves: aroundO11.moves.filter((m) => m[1] !== 8),
    pass: { ...play.pass, aim: [48, pivot.y], power: 1 },
  };
  const trace = capturePass(setup, plan, heldPlane);
  const t = 149 / 120;
  assert.deepEqual(trace.obstruction.ids, [8]);
  assert.equal(trace.obstruction.t, t);
  assert.equal(trace.samples.at(-1).t, t);
  assert.equal(trace.contact, undefined);
  for (const stride of [1, 2, 4]) {
    const r = contest(trace, 394065380, { stride });
    assert.equal(r.outcome, "unresolved");
    assert.equal(r.holder, undefined);
    assert.deepEqual(r.rolls, []);
    assert.equal(possessionReview(trace, r, t), RELEASE_REVIEW);
    assert.equal(
      possessionReview(trace, r, 1.24),
      "unverified release speed and spin",
    );
  }
  assert.deepEqual(control(trace, 0), {
    kind: "unresolved",
    first: t,
    t,
  });
});
