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
import { reviewedStrides } from "./reviewed-strides.js";
import { recordedPass, surfacePlan, verdicts } from "./sweep-records.js";
import { surfaceFilm } from "./surface-film.js";
import { openingFlight } from "./throw-order.js";

test("the two cameras give O12 one throw and O9 one external route", () => {
  const saved = JSON.parse(readFileSync("reports/reception-paired.json", "utf8"));
  const pace = surfacePlan("pace");
  for (const group of cameras) {
    const plan = surfacePlan(group);
    const fit = saved.find((r) => r.source === (group === "broadcast" ? "lines" : "feet") &&
      r.rim === 142 && r.through === 435);
    assert.deepEqual(openingFlight(plan), fit.flight);
    assert.deepEqual(plan.orders.filter((p) => p.id !== 9), pace.orders.filter((p) => p.id !== 9));
    assert.deepEqual(Object.keys(plan.reception).sort(),
      ["id", "incoming", "jumpAt", "kind", "reach", "reachAt", "turnAt"]);
    assert.equal(plan.reception.jumpAt, 1.1);
    assert.equal(plan.reception.kind, "sky");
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
    for (const side of ["L", "R"]) assert.ok(hands.joints.includes("pinky03_" + side));
    assert.equal(summary.stopAt, view.at);
    assert.equal(summary.through, view.through);
    assert.equal(ordinary.summary.stopAt, view.through);
    assert.equal(view.frames.length, 12);
    assert.equal(view.image(0), undefined);
    assert.equal(view.image(2), undefined);
    assert.equal(view.image(view.at).disc, undefined);
    for (const [i, tick] of view.frames.entries()) {
      const frame = view.image(tick / hz);
      assert.equal(frame.frame, 3108 + i);
      assert.ok(frame.delta <= .5 / hz);
      assert.equal(Boolean(frame.disc), i <= 9);
    }
    assert.deepEqual(record.at(-2).warnings, []);
    assert.deepEqual(record.at(-1).warnings, [{ ids: [9] }]);
    assert.equal(record.length, ordinary.record.length + 1);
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
  assert.equal(end.t, 1.4);
  assert.equal(run.history.at(-2).t, 167/120);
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
  tape.cuts.alternate = trial;
  await assert.rejects(replay(), /rim/);
  trial.flight = field.map((q) => q.disc);
  field.at(-1).disc = field[0].disc;
  const film = await replay();
  checkReach(film, view);
  assert.deepEqual(film.history.at(-1).disc, end.disc);
  assert.deepEqual(film.history.at(-1).players, end.players);
  trial.flight.pop();
  await assert.rejects(replay(), /rim/);
});
