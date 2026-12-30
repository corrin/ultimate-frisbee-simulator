import test from "node:test";
import assert from "node:assert/strict";
import { positionFrame } from "./approach-vector.js";
import { continuation, replaySlice, scriptSlice } from "./motion.js";
import { motionReplay } from "./motion-replay.js";
import { executeSlice } from "./execute-slice.js";
import { passage } from "./recording.js";
import { scrimmage } from "./ultimate-track.js";

const frames = passage({ source: "2_5", start: 0, velocities: true });
const sprint = {
  clip: 5,
  first: 11,
  last: 16,
  script: "coast",
  throws: "tags",
};

test("a position-only opening cannot read a holder, a velocity, or a later position", () => {
  const prefix = structuredClone(frames.slice(23, 27));
  const forbidden = {
    get() {
      assert.fail("Only earlier player positions are available");
    },
  };
  for (const f of prefix) {
    Object.defineProperty(f, "holder", forbidden);
    for (const p of f.players) {
      Object.defineProperty(p, "vx", forbidden);
      Object.defineProperty(p, "vy", forbidden);
    }
  }
  prefix[0].players.reverse();
  Object.defineProperty(prefix, 3, forbidden);
  const request = positionFrame(prefix, 2);
  const d9 = request.players.find((p) => p.id === 9);
  assert.ok(Math.hypot(d9.vx - 5.95, d9.vy - 4.75) < 1e-9);
  assert.deepEqual(Object.keys(request), ["t", "players"]);
  for (const method of ["positions", "lastStep"]) {
    const plan = continuation(prefix, 2, 3, method);
    assert.deepEqual(plan.start, continuation(frames, 25, 26, method).start);
    assert.deepEqual(plan.events, []);
    assert.equal(plan.start.holder, undefined);
    assert.equal(executeSlice(plan).team.read().length, 14);
  }
});

test("a missing frame, malformed clock or missing player blocks the request", () => {
  assert.throws(() => positionFrame(frames, 0), /earlier/);
  assert.deepEqual(positionFrame(frames, 1), positionFrame(frames, 1, 2));
  assert.throws(() => positionFrame(frames, 2, 3, 15), /Missing frame/);
  for (const change of [
    (f) => f.players.pop(),
    (f) => (f.players[0].id = f.players[1].id),
    (f) => (f.players[0].x = NaN),
    (f) => (f.players[0].team = 3),
    (f) => (f.t += 0.01),
  ]) {
    const clip = structuredClone(frames.slice(0, 3));
    change(clip[1]);
    assert.throws(() => positionFrame(clip, 2), /player/);
  }
});

test("D9 can reach the exported sprint with a longer run but the higher position estimate stays unresolved", () => {
  const run = (start) => motionReplay(frames, { ...sprint, start });
  const short = run("restart");
  const longer = run("stride3");
  const estimate = run("positions");
  const player = (r) => r.states.find((p) => p.id === 9);
  assert.ok(Math.abs(player(short).velocityError - 0.964526) < 1e-5);
  assert.equal(player(longer).startSeconds, 3);
  assert.equal(player(longer).latestInputFrame, 13);
  assert.ok(player(longer).requestMiss < 1e-9);
  assert.equal(player(estimate).latestInputFrame, 11);
  assert.ok(Math.abs(player(estimate).requestMiss - 0.427821) < 1e-5);
  assert.ok(estimate.states.slice(0, 14).every((p) => p.positionError < 1e-9));
  assert.deepEqual(
    replaySlice(frames, 11, 16, 11, "coast", undefined, undefined, "positions")
      .states,
    estimate.states,
  );
  const from = longer.plan.start;
  for (const p of short.states.slice(0, 14)) {
    assert.equal(
      from.preparation.playerTicks[p.id] ?? 180,
      p.velocityError > 0.01 ? 360 : 180,
    );
    if (p.velocityError <= 0.01)
      assert.deepEqual(
        from.players.find((q) => q.id === p.id),
        short.plan.start.players.find((q) => q.id === p.id),
      );
  }
  assert.throws(
    () => replaySlice(frames, 11, 16, 11, "coast", 14, undefined, "positions"),
    /No release/,
  );
});

test("the sprint start can put D10 and O11 into contact beside the sideline", () => {
  const clip = passage({ source: "2_15", start: 0, velocities: true });
  for (const method of [
    "stride",
    "stride3",
    "stride45",
    "lastStep",
    "positions",
  ]) {
    const plan = scriptSlice(clip, 112, 117, "history", [], method);
    const all = executeSlice(plan);
    const pair = (p) => p.id === 10 || p.id === 11;
    plan.start.players = plan.start.players.filter(pair);
    plan.start.preparation.orders = plan.start.preparation.orders.filter(pair);
    for (const e of plan.events) {
      if (e.orders) e.orders = e.orders.filter(pair);
      if (e.pivot && ![10, 11].includes(e.pivot.holder)) e.pivot = {};
    }
    assert.deepEqual(executeSlice(plan).contact, all.contact);
    if (["stride", "stride3", "stride45"].includes(method)) {
      assert.deepEqual(all.contact.ids, [10, 11]);
      assert.ok(Math.abs(all.contact.t - 37 / 120) < 1e-9);
      assert.ok(all.contact.distance < 0.64);
    } else assert.equal(all.contact, undefined);
  }
});

test("15 Hz and 10 Hz free runs share each of 48 motor steps in 0.4 seconds", () => {
  const pose = frames[25].players;
  const series = (hz) =>
    Array.from({ length: 1 + hz * 0.4 }, (_, i) => ({
      t: i / hz,
      players: pose,
    }));
  const run = (hz) => {
    const lineup = series(hz);
    const plan = continuation(lineup, 0, lineup.length - 1, "stride3", hz);
    const steps = [];
    executeSlice(plan, {
      observe(t, p) {
        steps.push({ t, p });
      },
    });
    return steps;
  };
  const a = run(10),
    b = run(15);
  assert.equal(a.length, 49);
  assert.equal(b.length, 49);
  for (let i = 0; i < a.length; i++) {
    assert.ok(Math.abs(b[i].t - i / 120) < 1e-10);
    assert.deepEqual(a[i].p, b[i].p);
  }
  const q = continuation(series(15), 0, 6, "stride3", 15);
  assert.throws(() => executeSlice({ ...q, keepRunning: false }), /clock/);
  assert.throws(() => executeSlice({ ...q, hz: 25 }), /clock/);
});

test("scrimmage positions survive without the mixed opening or contaminated end velocities", () => {
  const rows = frames.slice(0, 11).flatMap((f, frame) =>
    f.players.map((p) => ({
      ...p,
      frame,
      class: p.team ? "defense" : "offense",
      holder: false,
    })),
  );
  rows[0].x = 540.88;
  const s = scrimmage("2_1_2", rows);
  assert.equal(s.frames.length, 10);
  assert.equal(s.frames[0].players[0].vx, undefined);
  assert.equal(s.frames[2].players[0].vy, undefined);
  assert.ok(Number.isFinite(s.frames[3].players[0].vy));
  assert.equal(s.frames[1].t, 1 / 15);
  const v = positionFrame(s.frames, 1, 2, 15).players[0].vx;
  const [a, b] = s.frames;
  assert.ok(Math.abs(v - 15 * (b.players[0].x - a.players[0].x)) < 1e-8);
  assert.throws(() => continuation(s.frames, 1, 7, "stride3", 15), /velocity/);
  const play = continuation(s.frames, 1, 7, "lastStep", 15);
  assert.equal(executeSlice(play).team.read().length, 14);
  const long = [
    ...rows,
    ...Array.from({ length: 154 }, (_, i) =>
      rows.slice(14, 28).map((p) => ({ ...p, frame: 11 + i })),
    ).flat(),
  ];
  const cropped = scrimmage("3_1_14", long);
  assert.equal(cropped.frames.length, 161);
  assert.equal(cropped.lastVector, 159);
  assert.ok(Number.isFinite(cropped.frames.at(-3).players[0].vx));
  assert.equal(cropped.frames.at(-2).players[0].vx, undefined);
});
