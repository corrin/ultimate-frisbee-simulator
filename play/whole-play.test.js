import { test } from "node:test";
import assert from "node:assert/strict";
import { autoType, csvParse, mean, scaleLinear } from "d3";
import { readFileSync } from "node:fs";
import plans from "../examples/whole-play.json" with { type: "json" };
import registered from "../examples/registered.json" with { type: "json" };
import turns from "../examples/facing.json" with { type: "json" };
import { compareTurns, photographs } from "./check-facing.js";
import { liveStates } from "./whole-output.js";
import { cutOrder } from "./cut-orders.js";
import { lineup } from "./disc.js";
import { receiverOnly, referenceReceiver, referencePass } from "./rehearse.js";
import { arrivalBracket, receiveOrder } from "./receive-orders.js";
import { comparison, rehearseSlice, rosterErrors, surfaceLimit } from "./check-whole.js";
import { target, wholeScore } from "./whole-score.js";
import { trackLimits } from "./whole-evidence.js";

const returning = plans.find((p) => p.clip === 5 && p.number === 2);
const { track, check } = comparison(returning);

test("a cutter watching the disc can sprint forward, shuffle or backpedal", () => {
  const run = (face) => {
    const team = lineup({ players: [{ id: 7, team: 1, x: 30, y: 25 }] }, true);
    for (let i = 0; i < 360; i++)
      team.advance([cutOrder(team.catchBodies()[0], [15, 0], face)], 1 / 120);
    return team.catchBodies()[0];
  };
  const forward = run([1, 0]), across = run([0, 1]), retreat = run([-1, 0]);
  assert.deepEqual(forward, run());
  assert.equal(forward.state, "sprint");
  assert.equal(across.state, "shuffle");
  assert.equal(retreat.state, "backpedal");
  assert.ok(forward.vel.x > 8 && across.vel.x < 5 && retreat.vel.x < 5);
});

test("O6 cannot keep sprint pace while facing across the return", async () => {
  const plan = registered.find((p) => p.clip === 5 && p.number === 2);
  const { track } = comparison(plan);
  const target = scaleLinear(track.map((p) => p.t), track.map(({ players }) => {
    const { x, y } = players.find((p) => p.id === 6);
    return [x, y];
  }));
  const attempt = (turn) => receiveOrder(plan, 6, mean(arrivalBracket(plan)), 0.25, turn);
  const speed = ({ vx, vy }) => Math.hypot(vx, vy);
  for (const hz of [120, 240]) {
    const rush = await referenceReceiver({ ...plan, reception: attempt(false) }, { hz });
    const turn = await referenceReceiver({ ...plan, reception: attempt(true) }, { hz });
    const tick = Math.round(attempt(true).turnAt * hz);
    assert.deepEqual(turn.history.slice(0, tick + 1), rush.history.slice(0, tick + 1));
    assert.ok(speed(turn.history[tick].players[0]) > 7);
    assert.deepEqual(turn.touch.ids, [6]);
    assert.ok(turn.touch.t > rush.touch.t);
    const crossing = rush.history.length - 1;
    assert.ok(speed(rush.history[crossing].players[0]) > 6);
    assert.ok(speed(turn.history[crossing].players[0]) < 5);
    const { t, players: [receiver] } = turn.history.at(-1);
    const [x, y] = target(t);
    assert.ok(Math.hypot(receiver.x - x, receiver.y - y) > 0.3);
  }
});

test("O6's loose foot blocks the ordinary reception before the 240 Hz reach", async () => {
  const plan = registered.find((p) => p.clip === 5 && p.number === 2);
  const reception = receiveOrder(plan, 6, mean(arrivalBracket(plan)), 0.25, true);
  const run = await receiverOnly({ ...plan, reception }, { hz: 240 });
  assert.equal(run.reference, undefined);
  assert.equal(run.touch, undefined);
  assert.equal(run.shift?.kind, "Planted foot moved");
  assert.equal(run.shift.id, 6);
  assert.equal(run.shift.side, "R");
  assert.equal(run.history.length, 88);
  assert.equal(run.history.at(-1).t, run.shift.t);
  assert.ok(run.shift.gap > .28 && run.shift.t < reception.reachAt);
  const replay = await referencePass(plan, { hz: 240 });
  assert.ok(replay.reference);
  assert.equal(replay.handFault?.id, 5);
  assert.equal(replay.supportFault?.id, 12);
  assert.ok(replay.supportFault.t < replay.history.at(-1).t);
});

test("each UFA replay keeps 14 players and one free disc until the first disputed step", async () => {
  const limits = [[97, 227], [128, 257], [80, 160], [108, 217]];
  const photos = photographs();
  const reviewRows = csvParse(readFileSync("reports/facing-angles.csv", "utf8"), autoType);
  assert.equal(registered.length, limits.length);
  for (const [i, plan] of registered.entries()) {
    const { track, check } = comparison(plan);
    for (const [j, hz] of [120, 240].entries()) {
      const run = await referencePass(plan, { hz, inspectBody: true });
      const review = surfaceLimit(plan, run, hz, "registered");
      const score = wholeScore(plan, check, track, run, hz, review);
      const s = score.summary;
      const changed = turns[i];
      assert.deepEqual(changed.launch, plan.launch);
      assert.deepEqual(changed.reception, plan.reception);
      const revised = await referencePass(changed, { hz, inspectBody: true });
      assert.equal(revised.decisions.length, 0);
      const limit = surfaceLimit(changed, revised, hz, "facing");
      const second = wholeScore(changed, check, track, revised, hz, limit);
      for (const k of ["through", "stopAt", "reviewAt", "ids", "playerPeak", "jointDiscPeak"])
        assert.equal(second.summary[k], s[k]);
      const compared = compareTurns(changed, hz, photos,
        run.history.slice(0, score.ticks.length), revised.history.slice(0, second.ticks.length));
      assert.deepEqual(compared, reviewRows.filter((r) =>
        r.clip === s.clip && r.pass === s.pass && r.hz === hz));
      for (const r of compared) {
        if (r.t > s.through || r.t > second.summary.through) {
          assert.deepEqual([r.clip, r.pass, r.video, hz], [5, 4, 600, 120]);
          assert.equal(r.before, null);
          assert.equal(r.after, null);
          continue;
        }
        if (!r.supported || !r.cued) continue;
        assert.ok(Number.isFinite(r.afterError) && r.afterError < 45);
        const movement = rosterErrors(revised, second).find((v) => v.id === r.id);
        assert.ok(movement.peak <= target && movement.worstObserved100ms < 0.5);
      }
      const rows = liveStates(run, score);
      assert.ok(Math.abs(s.through * hz - limits[i][j]) < 1e-8);
      assert.ok(s.through < s.stopAt && s.through < s.reviewAt && s.through < s.duration);
      assert.equal(rows.length, (limits[i][j] + 1) * 15);
      assert.equal(run.decisions.length, 0);
      for (let k = 0; k < rows.length; k += 15) {
        const team = rows.slice(k, k + 15);
        assert.equal(new Set(team.map((r) => r.player)).size, 15);
        assert.ok(team.every((r) => r.tick === k / 15 && r.t < s.reviewAt &&
          [r.x, r.y, r.vx, r.vy].every(Number.isFinite)));
        assert.ok(team.slice(0, 14).every((r) => Number.isFinite(r.facing)));
        const d = team.at(-1);
        assert.equal(d.player, "disc");
        assert.ok([d.height, d.vertical, d.qx, d.qy, d.qz, d.qw, d.wx, d.wy, d.wz]
          .every(Number.isFinite));
      }
      assert.ok(score.exposures.every((e) => e.shared === (e.t <= s.through)));
      assert.equal(s.firstBreach === null, i === 1 || i === 2);
      if (i === 2) {
        assert.ok(s.playerPeak < target && s.jointDiscPeak < target && s.sharedRayPeak < target);
        assert.ok(rosterErrors(run, score).find((r) => r.id === 8).worstObserved100ms > 1);
      }
    }
  }
});

test("a grazing warning can precede visible overlap by many steps", async () => {
  await assert.rejects(rehearseSlice(registered[0], 0, 98), /disputed/);
});

test("the coach can ask for an impossible run without replacing the motor", async () => {
  const plan = structuredClone(returning);
  const p = plan.orders[0];
  p.cuts[0] = [-100, 0];
  const { history, decisions } = await referencePass(plan, { throughTick: 1 });
  const [a, b] = history.map((f) => f.players.find((q) => q.id === p.id));
  assert.ok(Math.hypot(a.vx - b.vx, a.vy - b.vy) < 1);
  assert.ok(Math.hypot(b.x - a.x, b.y - a.y) < 0.1);
  assert.notEqual(b.vx, -100);
  assert.deepEqual(decisions, []);
  assert.throws(() => cutOrder({ id: 2 }, [NaN, 3]), /direction/);
});

test("incomplete cuts, unpaired runners and incompatible clocks cannot enter", () => {
  for (const mutate of [
    (p) => p.orders.pop(),
    (p) => p.orders[13].id = 1,
    (p) => p.orders[0].start.pop(),
    (p) => p.orders[1].hz = 20,
    (p) => p.orders[4].cuts[2][1] = NaN,
    (p) => p.orders[10].cuts.pop(),
    (p) => p.orders[8].runInTicks = 179,
    (p) => p.orders[8].approachFace = [0, 0],
    (p) => p.orders[0].faces = [[1, 0]],
    (p) => p.orders[0].faces = p.orders[0].cuts.map(() => [NaN, 1]),
    (p) => p.flight.velocity.pop(),
  ]) {
    const plan = structuredClone(returning);
    mutate(plan);
    assert.throws(() => referencePass(plan));
  }
  assert.throws(() => referencePass(returning, { hz: 37 }));
  assert.throws(() => referencePass(returning, { throughTick: 97 }));
});

test("two observed marking gaps contradict ten centimetres even before fitting", () => {
  const rows = plans.flatMap((p) => trackLimits(p, comparison(p).track));
  const conflicts = rows.filter((r) => r.minimumPairError > target && r.id < r.neighbour);
  assert.deepEqual(conflicts.map((r) => [r.clip, r.pass, r.closestFrame, r.id, r.neighbour]),
    [[5, 1, 30, 8, 14], [2, 4, 150, 7, 11]]);
  const d2 = rows.find((r) => r.clip === 5 && r.pass === 4 && r.id === 2);
  assert.equal(d2.frame, 122);
  assert.equal(d2.step, 0.3);
  assert.ok(d2.minimumAcceleration > 15.96 && d2.minimumAcceleration < 15.97);
  assert.ok(d2.minimumErrorAtFive > 0.59);
});

test("all fourteen and the disc share the return until the first disputed touch", async () => {
  for (const hz of [120, 240]) {
    const run = await referencePass(returning, { hz });
    const score = wholeScore(returning, check, track, run, hz);
    const { summary, ticks, exposures } = score;
    assert.equal(run.decisions.length, 0);
    assert.equal(summary.stop, "Possible touch");
    assert.equal(summary.ids, "6");
    assert.equal(summary.sharedExposures, 12);
    assert.equal(summary.sharedRays, 3);
    assert.equal(summary.firstBreach, null);
    assert.equal(exposures.length, 15);
    assert.equal(ticks.length, run.history.length - 1);
    assert.equal(ticks[0].disc, null);
    assert.ok(ticks.every((p) => p.errors.length === 14 && p.t < run.touch.t));
    assert.ok(summary.playerPeak < target);
    assert.ok(summary.jointDiscPeak < target);
    assert.ok(summary.sharedRayPeak < target);
    assert.ok(summary.sharedThrough - summary.sharedFrom >= 0.5);
    assert.ok(!summary.leadReversed && !summary.sideReversed);
    const speeds = rosterErrors(run, score);
    assert.equal(speeds.length, 14);
    assert.ok(speeds.every((p) => Number.isFinite(p.meanVectorError100ms) &&
      p.meanVectorError1s == null));
    const shorter = wholeScore(returning, check, track, run, hz, { t: 0.5 });
    assert.ok(shorter.summary.through < 0.5);
    assert.ok(shorter.summary.sharedExposures < 12);

    if (hz === 120) {
      const broken = structuredClone(track);
      broken[2].players.splice(4, 1);
      assert.throws(() => wholeScore(returning, check, broken, run, hz), /player/);
      const drifted = structuredClone(track);
      drifted[2].players[3].x += 1;
      const missed = wholeScore(returning, check, drifted, run, hz);
      assert.ok(missed.summary.firstBreach > 0.1 && missed.summary.firstBreach < 0.2);
      assert.ok(missed.summary.playerPeak > 0.9);
      for (const key of ["disc", "discVelocity", "omega", "orientation"]) {
        const edit = structuredClone(run);
        edit.history[2][key][1] += 0.01;
        assert.throws(() => wholeScore(returning, check, track, edit, hz), /disc/);
      }
      const bad = structuredClone(run);
      bad.history[3].players[13].x += 0.01;
      assert.throws(() => wholeScore(returning, check, track, bad, hz), /ground step/);
      bad.history.splice(3, 1);
      assert.throws(() => wholeScore(returning, check, track, bad, hz), /clock/);
    }
  }
});

test("a slice between cut orders reproduces velocities, poses and the full flight state", async () => {
  const run = await referencePass(returning, { bake: true, throughTick: 43 });
  const slice = await rehearseSlice(returning, 17, 38, { bake: true, group: "whole" });
  assert.equal(slice.history[0].players.length, 14);
  assert.ok(slice.history[0].players.every((p) => [p.vx, p.vy].every(Number.isFinite)));
  for (const key of ["discVelocity", "omega", "orientation"])
    assert.ok(slice.history[0][key].every(Number.isFinite));
  assert.deepEqual(slice.history, run.history.slice(17, 39));
  assert.deepEqual(slice.poses, run.poses.slice(17, 39));
  const late = structuredClone(returning);
  for (const p of late.orders) p.cuts[4] = [99, 99];
  const same = await referencePass(late, { throughTick: 43 });
  assert.deepEqual(same.history, run.history);
  await assert.rejects(rehearseSlice(returning, 95, 96, { group: "whole" }), /disputed/);
  await assert.rejects(rehearseSlice(late, 17, 38, { group: "whole" }), /Unreviewed/);
});
