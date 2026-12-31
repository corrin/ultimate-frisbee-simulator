import { test } from "node:test";
import { autoType, csvParse } from "d3";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { cameras, checkReach, receptionView } from "./reception-view.js";
import { meeting } from "./reception-play.js";
import { confirm, handContact } from "./review-reception.js";
import { gripGap } from "./reception-gap.js";
import { receiverTrial } from "./project-strides.js";
import { rehearse, receiverOnly } from "./rehearse.js";
import { reviewedStrides } from "./reviewed-strides.js";
import { broadcast, pincers, pincerControl, recordedPass, surfacePlan, sweepTable, turnRunner, verdicts } from "./sweep-records.js";
import { surfaceFilm } from "./surface-film.js";
import { openingFlight } from "./throw-order.js";

test("the two cameras give O12 one throw and O9 one external route", () => {
  const saved = JSON.parse(readFileSync("reports/reception-paired.json", "utf8"));
  const pace = surfacePlan("pace");
  for (const group of broadcast) {
    const plan = surfacePlan(group);
    const fit = saved.find((r) => r.source === (group === "broadcast" ? "lines" : "feet") &&
      r.rim === 142 && r.through === 435);
    assert.deepEqual(openingFlight(plan), fit.flight);
    assert.deepEqual(plan.orders.filter((p) => p.id !== 9), pace.orders.filter((p) => p.id !== 9));
    assert.deepEqual(Object.keys(plan.reception).sort(),
      ["closeAt", "id", "incoming", "jumpAt", "reach", "reachAt", "turnAt"]);
    assert.ok(plan.reception.closeAt >= plan.reception.reachAt);
    assert.equal(plan.reception.jumpAt, 1.1);
    assert.equal(plan.reception.kind, undefined);
    assert.equal(plan.launch.order.type, "backhand");
    assert.equal(plan.releaseVideo, 397);
    assert.notDeepEqual(plan.launch, pace.launch);
    assert.notDeepEqual(plan.orders[8], pace.orders[8]);
    plan.orders[8].start[2] = 0;
    assert.ok(surfacePlan(group).orders[8].start[2] > 4);
  }
  const request = { source: "lines", model: "body7", jumpAt: 1.1 };
  assert.throws(() => meeting({ ...request, rim: 0 }), /launch/);
  assert.throws(() => meeting({ ...request, model: "absent" }), /jump/);
  assert.throws(() => recordedPass("sky", 120, "rim"), /rim/);
});

test("O11 changes the requested facing without editing any cut or the opening velocities", () => {
  assert.deepEqual(cameras, [...broadcast, ...pincers]);
  for (const [k, group] of pincers.entries()) {
    const baseline = surfacePlan(broadcast[k]);
    const plan = surfacePlan(group);
    assert.deepEqual(plan.launch, baseline.launch);
    assert.deepEqual(plan.reception.reach, baseline.reception.reach);
    assert.deepEqual(plan.reception.incoming, baseline.reception.incoming);
    assert.equal(plan.reception.reachAt, baseline.reception.reachAt);
    assert.equal(plan.reception.kind, undefined);
    assert.ok(Math.abs(Math.hypot(...plan.reception.plane) - 1) < 1e-10);
    const control = pincerControl(k ? "feet" : "lines");
    assert.deepEqual(control.orders, turnRunner(baseline.orders, 11, -190));
    assert.equal(plan.catchRun, "takeoff");
    assert.deepEqual(plan.orders, control.orders.map((order) => {
      const ticks = { 4: 214, 6: 208 }[order.id];
      return ticks ? { ...order, runInTicks: ticks } : order;
    }));
    const runner = plan.orders.find((p) => p.id === 11);
    const old = baseline.orders.find((p) => p.id === 11);
    assert.deepEqual(runner.faces.slice(0, 21), old.faces.slice(0, 21));
    assert.notDeepEqual(runner.faces[21], old.faces[21]);
    assert.deepEqual({ ...runner, faces: old.faces }, old);
    assert.throws(() => turnRunner(plan.orders, 11, Infinity), /turn/);
    assert.throws(() => turnRunner([], 11, 0), /turn/);
    assert.throws(() => turnRunner(plan.orders, 7, -105, 30), /turn/);
  }
});

test("the moving-rim comparison cannot give a catch to an ordinary run", async () => {
  const plan = surfacePlan("pincer");
  const team = await rehearse(plan, { hz: 120 });
  assert.equal(team.trial, undefined);
  assert.equal(team.reference, undefined);
  assert.deepEqual(team.contact.ids, [3, 5]);
  assert.equal(team.contact.t, 0);
  assert.equal(team.history.length, 1);
  for (const hz of [120, 240]) {
    const runner = await receiverOnly(plan, { hz, inspectJump: true });
    assert.equal(runner.reference, undefined);
    assert.equal(runner.shift, undefined);
    assert.deepEqual(runner.touch.ids, [9]);
    const grip = runner.jumps.at(-1)[0];
    assert.equal(grip.technique, "sky");
    assert.equal(grip.hands, "both");
    assert.equal(runner.touch.t, recordedPass("pincer", hz).summary.stopAt);
    assert.ok(runner.history.every((p) => p.held === undefined));
  }
});

test("alternate film clocks agree through the separate rim and reject a partial IPC review", () => {
  for (const group of cameras) for (const hz of [120, 240]) {
    const view = receptionView(group, hz, 397);
    const ordinary = recordedPass(group, hz);
    const { record, summary } = recordedPass(group, hz, "rim");
    const pairs = readFileSync("reports/sweep-" + group + "-2-4-" + hz + "-rim-pairs.csv", "utf8");
    const last = csvParse(pairs, autoType).find((row) =>
      row.tick === record.length - 1 && row.a === 9 && row.b === 0);
    assert.equal(last.gap, 0);
    for (const test of ["three", "ipc", "tight", "additive"])
      assert.equal(last[test], "True");
    const hands = csvParse(readFileSync("reports/" + group + "-rim-intersection.csv", "utf8"), autoType)
      .find((row) => row.hz === hz);
    assert.equal(hands.tick, last.tick);
    assert.equal(hands.t, view.at);
    assert.equal(hands.gap, view.shift);
    assert.equal(view.joints, hands.joints);
    assert.equal(view.rightGap, hands.rightGap);
    assert.equal(view.leftGap, hands.leftGap);
    const pincer = pincers.includes(group);
    if (pincer) {
      assert.equal(hands.leftGap, 0);
      assert.equal(hands.rightGap, 0);
      assert.equal(hands.technique, "sky");
      assert.equal(hands.hands, "both");
      const stem = "reports/sweep-" + group + "-2-4-" + hz + "-rim-";
      const closure = sweepTable(stem + "closure.csv");
      for (const side of ["L", "R"]) {
        assert.match(hands.joints, new RegExp("index0[123]_" + side));
        const checks = closure.filter((q) => q.hand === side);
        assert.deepEqual(checks.map((q) => q.pieces), [1, 8, 16, 32, 64]);
        const disputed = group === "pincer-feet" && hz === 240 && side === "L";
        for (const q of checks) {
          assert.equal(q.tick, last.tick);
          assert.ok(q.start >= view.through && q.end <= view.at + 1e-10 && q.end > q.start);
          assert.equal(q.tight, true);
          // The fine left-hand interval in the second fit starts a
          // subdivision earlier under Tight Inclusion alone.
          const confirmed = !(disputed && q.pieces === 64);
          assert.equal(q.additive, confirmed);
          assert.equal(q.overlap, confirmed);
        }
        assert.equal(checks.at(-1).segment, hz === 120 ? 37 : disputed ? 60 : 61);
      }
      assert.ok(sweepTable(stem + "intervals.csv").every((r) => r.handsClear));
      assert.equal(sweepTable("reports/" + group + "-turf.csv")
        .filter((p) => p.hz === hz && !p.crossings && p.stanceChange === 0).length, 14);
    } else assert.ok(hands.joints.includes("middle03_R") && hands.rightGap === 0 && hands.leftGap > 0);
    assert.equal(summary.stopAt, view.at);
    assert.equal(summary.through, view.through);
    assert.equal(ordinary.summary.stopAt, view.capsuleAt);
    assert.ok(view.capsuleAt <= view.at && view.through < view.at);
    assert.equal(view.frames.length, pincer ? 13 : 12);
    assert.equal(view.image(0), undefined);
    assert.equal(view.image(2), undefined);
    assert.equal(view.image(view.at).disc, undefined);
    for (const [i, tick] of view.frames.entries()) {
      const frame = view.image(tick / hz);
      assert.equal(frame.frame, 3108 + i);
      assert.ok(frame.delta <= .5 / hz);
      assert.equal(frame.delta, Math.abs(frame.offset));
      assert.ok(Math.abs(view.firstTime + i * 1001 / 60000 - tick / hz - frame.offset) < 1e-12);
      assert.equal(Boolean(frame.disc), i <= 9);
    }
    assert.deepEqual(record.at(-2).warnings, []);
    assert.deepEqual(record.at(-1).warnings, [{ ids: [9] }]);
    if (view.envelope) {
      assert.equal(group, "pincer-feet");
      assert.deepEqual(view.envelope[0], [0, 12]);
      assert.deepEqual(view.envelope.at(-1), [last.tick, 9]);
      assert.ok(record.length > ordinary.record.length);
    } else assert.equal(record.length, ordinary.record.length + view.capsules - 1);
    assert.deepEqual(record.slice(0, ordinary.record.length).map((r) => r.stamp),
      ordinary.record.map((r) => r.stamp));
    assert.ok(record.every((step) => step.rim && step.pairs === 105));
    assert.ok(view.runner < .10 && view.stereo > .31);
    assert.ok(view.rightHeld < .10 && view.highHeld < .10);
  }
  const [{ stamp }] = recordedPass("broadcast", 120).record;
  const start = { tick: 0, t: 0, total: 105, tested: 0, warnings: 0, events: "[]", stamp };
  const last = { ...start, tick: 1, t: 1/120, tested: 1 };
  const plate = { tick: 1, a: 9, b: 0, gap: .0016, three: false, ipc: false,
    tight: false, additive: true, parts: 48, clear: 48 };
  const judge = (part) => verdicts([start, last], [{ ...plate, ...part }], 120, true);
  assert.deepEqual(judge({})[1].warnings, []);
  for (const change of [{ a: 8 }, { b: 10 }, { gap: 0 }, { tight: true }, { three: true },
    { ipc: true }, { clear: 16 }, { parts: 32, clear: 32 }, { parts: 0, clear: 0 }])
    assert.throws(() => judge(change));
});

test("the checked O9 play stops with the hand at the disc and retains a separate flight", async () => {
  const hz = 120, group = "broadcast";
  const { record } = recordedPass(group, hz, "rim");
  await assert.rejects(reviewedStrides(surfacePlan("pace"), { hz }, record), /rim/);
  const partial = structuredClone(record);
  delete partial[1].rim;
  await assert.rejects(reviewedStrides(surfacePlan(group), { hz }, partial), /rim/);
  const run = await confirm(group, hz, "rim");
  assert.deepEqual(run.decisions, []);
  assert.ok(run.history.every((p) => p.players.length === 14 && p.held === undefined));
  const end = run.history.at(-1);
  const choice = run.jumps.flat().find((p) => p.id === 9 && p.technique);
  assert.equal(choice.technique, "sky");
  assert.equal(choice.hands, "both");
  assert.equal(end.t, 169 * (1 / hz));
  assert.equal(run.history.at(-2).t, 1.4);
  const view = receptionView(group, hz, 397);
  const sample = handContact(run, group, hz);
  const reported = csvParse(readFileSync("reports/broadcast-rim-intersection.csv", "utf8"), autoType);
  assert.deepEqual(sample, reported.find((row) => row.hz === hz));
  assert.throws(() => handContact({ ...run, surfaces: [] }, group, hz), /contact pose/);
  const grip = gripGap(end, 9);
  assert.ok(Math.abs(grip.gap - view.shift) < 1e-8 && grip.gap > .16);
  assert.ok(grip.normalAngle > 60 && grip.incomingSpeed > 7.5);
  const { field, trial } = receiverTrial(run);
  const tape = { hz, field, lineup: run.lineup, cuts: { [group]: trial } };
  const replay = () => surfaceFilm(gzipSync(JSON.stringify(tape)).toString("base64"), group, hz);
  checkReach(await replay(), view);
  const touch = trial.touch;
  trial.touch = { ...touch, t: view.through };
  await assert.rejects(replay(), /rim evidence/);
  trial.touch = touch;
  const warnings = trial.capsules;
  trial.capsules = [warnings[0], warnings[0]];
  await assert.rejects(replay(), /rim evidence/);
  trial.capsules = warnings;
  tape.cuts.alternate = trial;
  await assert.rejects(replay(), /rim/);
  trial.flight = field.map((q) => q.disc);
  field.at(-1).disc = field[0].disc;
  const film = await replay();
  checkReach(film, view);
  assert.throws(() => checkReach({ ...film, capsules: film.capsules.slice(1) }, view), /clocks/);
  assert.deepEqual(film.history.at(-1).disc, end.disc);
  assert.deepEqual(film.history.at(-1).players, end.players);
  trial.flight.pop();
  await assert.rejects(replay(), /rim/);
});
