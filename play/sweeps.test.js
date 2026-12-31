import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { receiverTrial } from "./project-strides.js";
import { reviewedStrides } from "./reviewed-strides.js";
import { recordedPass, surfacePlan, verdicts } from "./sweep-records.js";
import { groundReview, surfaceFilm } from "./surface-film.js";
import { watchSupport } from "./check-turf.js";

test("both clocks distinguish running, reaching and a disputed reception on the same throw", () => {
  for (const hz of [120, 240]) {
    const base = recordedPass("wider", hz);
    const run = recordedPass("pace", hz);
    const off = (trial) => trial.runners.filter((p) =>
      Math.max(p.worstObserved100ms, p.worstMeanVectorError100ms) > 0.5).map((p) => p.id);
    assert.deepEqual(off(base), [6, 7, 9]);
    assert.deepEqual(off(run), [9]);
    assert.ok(run.runners.every((p) => p.meanVectorError100ms < 0.5));
    assert.equal(base.summary.jointDiscPeak, run.summary.jointDiscPeak);
    const jump = recordedPass("jump", hz);
    const camera = recordedPass("sky", hz);
    const { summary } = run;
    assert.equal(summary.stop, null);
    assert.equal(summary.lineups, 15);
    assert.equal(summary.sharedExposures, 32);
    assert.equal(summary.sharedRays, 7);
    assert.ok(summary.playerPeak < 0.10 && summary.jointDiscPeak < 0.10);
    assert.equal(jump.summary.stop, null);
    assert.equal(jump.summary.offender, "O9");
    assert.ok(jump.summary.playerPeak > 0.5);
    assert.equal(camera.summary.stop, "Possible touch");
    assert.equal(camera.summary.ids, "9");
    assert.ok(camera.summary.through < camera.summary.stopAt);
    assert.equal(camera.summary.firstBreach, 0);
    for (const trial of [jump, camera]) {
      assert.equal(trial.summary.jointDiscPeak, summary.jointDiscPeak);
      assert.deepEqual(trial.record[0].tested, [[12, 0]]);
      assert.equal(trial.record.length, 1 + Math.round((trial.summary.stopAt ?? 1.5) * hz));
    }
    assert.deepEqual(run.record.slice(0, hz), jump.record.slice(0, hz));
    assert.notEqual(run.record[0].stamp, camera.record[0].stamp);
    assert.notEqual(run.record.at(-1).stamp, jump.record.at(-1).stamp);
    // On the crown route the enclosing sphere precedes either surface check.
    assert.deepEqual(camera.record.at(-1).warnings, []);
    assert.equal(camera.record.length - 1, hz === 120 ? 169 : 337);
  }
});

test("a reviewed contact needs the actual UFA clock and all candidate pairs", () => {
  const [{ stamp }] = recordedPass("wider", 120).record;
  const start = { tick: 0, t: 0, total: 105, tested: 1, warnings: 0, events: "[]", stamp };
  const plate = { tick: 0, a: 12, b: 0, gap: 0.167, three: false, ipc: false };
  assert.deepEqual(verdicts([start], [plate], 120)[0].tested, [[12, 0]]);
  for (const bad of [{ stamp: "" }, { total: 104 }, { t: 0.005 }, { tick: 1 }, { tested: 0 }])
    assert.throws(() => verdicts([{ ...start, ...bad }], [plate], 120));
  for (const bad of [{ a: 9.5 }, { b: 12 }, { b: 5 }, { ipc: true }, { tight: false }, { gap: NaN }])
    assert.throws(() => verdicts([start], [{ ...plate, ...bad }], 120));
  assert.throws(() => verdicts([{ ...start, tested: 2 }], [plate, plate], 120));
  const stop = { ...start, tick: 1, t: 1 / 120, warnings: 1, events: '[{"ids":[9]}]' };
  const flagged = { ...plate, tick: 1, a: 9, tight: false, additive: true };
  assert.deepEqual(verdicts([start, stop], [plate, flagged], 120)[1].warnings, [{ ids: [9] }]);
  assert.throws(() => verdicts([start, stop], [plate, { ...flagged, additive: false }], 120));
  assert.throws(() => verdicts([start, stop, { ...start, tick: 2, t: 2 / 120, tested: 0 }],
    [plate, flagged], 120));
});

test("a filmed O12 opening keeps every native pose, ground reading and clock", async () => {
  const plan = surfacePlan("wider");
  for (const o of plan.orders) {
    o.cuts = o.cuts.slice(0, 1);
    if (o.faces) o.faces = o.faces.slice(0, 1);
  }
  const hz = 120;
  const { record } = recordedPass("wider", hz);
  const prefix = record.slice(0, 1 + hz / plan.orders[0].hz);
  const { rows, inspectStance } = watchSupport();
  const run = await reviewedStrides(plan, { hz, inspectStance }, prefix);
  assert.deepEqual(run.decisions, []);
  assert.equal(rows.length, 28 * prefix.length);
  assert.ok(rows.some((r) => r.low < 0));
  const { field, trial } = receiverTrial(run);
  const film = { hz, field, lineup: run.lineup, cuts: { wider: trial } };
  const pack = () => gzipSync(JSON.stringify(film)).toString("base64");
  const data = pack();
  const show = await surfaceFilm(data, "wider", hz);
  assert.deepEqual(show.turf, run.turf);
  const last = (prefix.length - 1) / hz;
  const support = groundReview(show.turf, last, hz);
  assert.equal(support.status, "Review ground support");
  assert.equal(support.below, new Set(rows.filter((r) => r.low < 0).map((r) => r.id)).size);
  for (const r of rows) {
    const delta = show.turf[r.tick][r.id - 1]["step" + r.side];
    assert.ok(Math.abs(delta - (r.step ?? 0)) < 1e-8);
  }
  assert.throws(() => groundReview(show.turf, last + 1 / hz, hz), /clock/);
  const hands = structuredClone(show.turf);
  assert.equal(support.crossed, new Set(hands.flat().filter((p) => p.crossing).map((p) => p.id)).size);
  assert.equal(support.wrist.step, Math.max(...hands.flatMap((g) => g.map((p) => Math.max(p.wristL, p.wristR)))));
  delete hands[0][6].crossing;
  assert.throws(() => groundReview(hands, last, hz), /hand/);
  const missing = structuredClone(show.turf);
  delete missing[1][8].stepR;
  assert.throws(() => groundReview(missing, last, hz), /shoe/);
  for (const [i, f] of show.history.entries()) {
    assert.equal(f.t, run.history[i].t);
    assert.deepEqual(f.players, run.history[i].players);
    assert.deepEqual(f.disc, run.history[i].disc);
    for (const [id, pose] of show.poses[i]) {
      const { hip, pos, rotation, rotations } = run.poses[i].get(id);
      assert.deepEqual(pose, { hip, pos, rotation, rotations });
      assert.deepEqual(f.landmarks.get(id).head, run.history[i].landmarks.get(id).head);
    }
  }
  await assert.rejects(surfaceFilm(data, "jump", hz), /Unknown/);
  await assert.rejects(surfaceFilm(data, "wider", 240), /Unknown/);
  const r = trial.steps.at(-1).receiver;
  r.rotation = [0, 0, 0, 0];
  await assert.rejects(surfaceFilm(pack(), "wider", hz), /pose/);
  r.turf.id = 11;
  await assert.rejects(surfaceFilm(pack(), "wider", hz), /lineup/);
  const stale = structuredClone(prefix);
  stale[0].tested = [];
  await assert.rejects(reviewedStrides(plan, { hz }, stale), /pair checks/);
  stale[0] = recordedPass("sky", hz).record[0];
  await assert.rejects(reviewedStrides(plan, { hz }, stale), /shapes differ/);
});
