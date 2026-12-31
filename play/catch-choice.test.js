import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { autoType, csvParse } from "d3";
import { Vector3 } from "three";
import armRange from "../reports/catch-arm-range.json" with { type: "json" };
import { Animator } from "../upstream/disc/src/entities/Animator.ts";
import { Locomotion } from "../upstream/disc/src/sim/Locomotion.ts";
import { laneRig } from "./lane-rig.js";
import { catchControl, catchWindow } from "./catch-choice.js";
import { checkClap } from "./check-claps.js";
import { clapOrder } from "./receive-orders.js";
import { attemptedCatch, receiveAt, receivingStation, stations } from "./catch-drill.js";
import { handOverlap, reachedOnBothClocks } from "./catch-observer.js";
import { catchTrial, rosterHeight } from "./check-catches.js";
import { drillEvidence, drillFilm, handArrival } from "./project-catches.js";
import { stationFilm } from "./catch-film.js";
import { sweepTable, verdicts } from "./sweep-records.js";

function receiver(id, facing = 0) {
  const height = rosterHeight(id);
  const player = new Locomotion().create({
    id, team: 0, pos: new Vector3(36, 0, 12), attr: { height }, facing,
  });
  const rig = laneRig(player);
  const anim = new Animator({ detail: 0.65 });
  const h = anim.add(rig, player, { id });
  anim.update(0);
  rig.root.updateMatrixWorld(true);
  const target = (x, y, z = 0.35) => {
    const aim = new Vector3();
    h.frame.toWorld(x, 0, z, aim);
    return aim.setY(y);
  };
  return { rig, h, height, target, bid: catchControl(h) };
}

test("the clap window follows the athlete's waist and chin, stretch follows the nearer arm", () => {
  const heights = new Set(), chins = new Set(), belts = new Set();
  for (let id = 1; id <= 14; id++) {
    const { rig, h, height, target, bid } = receiver(id, id * Math.PI / 7);
    try {
      const { waist, chin, span } = catchWindow(h, target(0, 1.3));
      assert.ok(waist > 0 && chin > waist && height > chin);
      for (const aim of [target(.1, chin + span), target(-.1, .05), target(.1, chin, 2 * span)]) {
        const request = catchWindow(h, aim);
        assert.ok(Math.min(request.left, request.right) > span);
        bid.request(aim);
        assert.equal(h.catching.kind, "rim");
        assert.equal(h.catching.hand, request.left <= request.right ? 1 : -1);
        bid.release();
      }
      heights.add(height);
      chins.add(chin);
      belts.add(waist);
      for (const [y, kind] of [[waist - 0.01, "scoop"], [waist, "pancake"],
          [chin, "pancake"], [chin + 0.01, "sky"]]) {
        bid.request(target(0, y));
        assert.equal(h.catching.kind, kind);
        bid.release();
        for (const side of [-1, 1]) {
          bid.request(target(side * span, y));
          assert.equal(h.catching.kind, "rim");
          assert.equal(h.catching.hand, side);
          bid.release();
        }
      }
    } finally {
      rig.dispose();
    }
  }
  assert.ok(heights.size === 14 && chins.size === 14 && belts.size === 14);
  assert.ok(Math.max(...heights) - Math.min(...heights) > .15);
});

test("a bid stays with one grip until release, a coach can explicitly choose another", () => {
  const { rig, h, target, bid } = receiver(9);
  try {
    const { waist, chin } = catchWindow(h, target(0, 1.3));
    const near = target(0, (waist + chin) / 2);
    const high = target(0, chin + 0.02);
    bid.request(near);
    bid.request(high);
    assert.equal(h.catching.kind, "pancake");
    assert.equal(h.catching.active, true);
    bid.release();
    bid.request(high);
    assert.equal(h.catching.kind, "sky");
    bid.request(high, undefined, "rim");
    assert.equal(h.catching.kind, "rim");
    assert.equal(h.carrying, false);
    assert.throws(() => bid.request(near, null, "clamp"), /Unknown/);
    bid.release();
    assert.throws(() => bid.request(target(0, NaN)), /Invalid/);
    const { plane, incoming } = receivingStation("high");
    const lift = new Vector3(...plane);
    const path = new Vector3(...incoming);
    assert.ok(lift.y > 0 && Math.abs(lift.length() - 1) < 1e-12 && Math.abs(lift.dot(path)) < 1e-9);
    for (const bad of [new Vector3(), new Vector3(0, NaN, 0), lift.clone().negate(), [0, 1, 0]])
      assert.throws(() => bid.request(near, path, undefined, "standard", bad), /grip plane/);
    assert.throws(() => bid.request(near, undefined, undefined, "standard", lift), /grip plane/);
    assert.throws(() => bid.request(near, path, undefined, "centre", lift), /grip plane/);
    assert.equal(h.catching.active, false);
  } finally {
    rig.dispose();
  }
});

const expected = {
  middle: ["pancake", "both"], high: ["sky", "both"], low: ["scoop", "both"],
  left: ["rim", "L"], right: ["rim", "R"], wide: ["rim", "L"],
};

for (const heights of [false, true]) test("O10's clap, pincers and stretches at " +
  (heights ? "roster heights" : "team height"), async () => {
  const path = heights ? "reports/catch-heights.csv" : "reports/catch-stations.csv";
  const checks = csvParse(readFileSync(path, "utf8"), autoType);
  const launch = receivingStation("middle").flight;
  assert.equal(checks.length, 14 * 2 * Object.keys(expected).length);
  for (const name of Object.keys(stations)) {
    for (const hz of [120, 240]) {
      const group = checks.filter((row) => row.name === name && row.hz === hz);
      assert.deepEqual(group.map((row) => row.id), Array.from({ length: 14 }, (_, i) => i + 1));
      assert.deepEqual(receivingStation(name).flight, launch);
      assert.deepEqual(await catchTrial(name, 9, hz, null, heights), { ...group[8], parts: group[8].parts ?? "" });
      for (const q of group) {
        assert.equal(q.stature, heights ? rosterHeight(q.id) : 1.83);
        assert.ok(q.handGap > 0 && q.peakTipStep > 0);
        assert.ok(q.turn > 0 && q.turn < Math.PI / 2 && q.forearmTurn <= q.turn);
        assert.match(q.turnJoint, /^(foreArm|upperArm|hand)_[LR]$/);
        assert.ok(Number.isInteger(q.turnTick) && q.turnTick > 0 && q.turnTick <= q.tick);
        assert.ok(q.peakBend > 0 && q.peakBend <= armRange.arms.L.bend);
        assert.ok(q.bendL <= armRange.arms.L.bend && q.bendR <= armRange.arms.R.bend);
        assert.deepEqual([q.technique, q.hands], expected[name]);
        if (name === "middle")
          assert.ok(q.aboveL > 0 && q.aboveR < 0 && q.palmL < 0 && q.palmR > 0);
        if (name === "high" || name === "low") {
          const up = name === "low" ? 1 : -1;
          for (const hand of ["L", "R"]) {
            assert.ok(up * q["thumb" + hand] > 0);
            assert.ok(up * q["thumbPlane" + hand] > 0);
            assert.ok(up * q["indexPlane" + hand] < 0);
          }
        }
        if (q.hands === "L") assert.ok(q.reachL < q.reachR);
        if (q.hands === "R") assert.ok(q.reachR < q.reachL);
        if (name === "wide") assert.ok(!q.warning && !q.intersection);
      }
    }
  }
});

test("a one-handed stretch cannot claim the wide throw", async () => {
  const station = receivingStation("wide");
  const run = await receiveAt(station, 120);
  const bid = attemptedCatch(station, 120, run);
  assert.equal(bid.warning, false);
  assert.ok(bid.t > bid.aim && bid.wrist > 0.5);
  assert.ok(run.history.every((r) => !("held" in r) && !("holder" in r)));
  assert.equal(run.decisions.length, 0);
  assert.throws(() => receivingStation("arbitrary"), /Unknown/);
  assert.throws(() => receiveAt(station, 60), /Unknown/);
  assert.throws(() => receiveAt(station, 120, { review() {}, kind: "sky" }), /automatic/);
  await assert.rejects(receiveAt(station, 120, {
    review: async ({ tick }) => ({ tick, pairs: 105, warnings: [], rim: true }),
  }), /Incomplete moving/);
});

test("O6's off-hand brush and contact before the reach disqualify a reception order", () => {
  const data = csvParse(readFileSync("reports/registered-grip-options.csv", "utf8"), autoType);
  const trials = (aim, lead, turn) => data.filter((q) => q.clip === 5 && q.pass === 2 &&
    q.kind === "auto" && q.aim === aim && q.lead === lead && q.turn === turn);
  for (const [lead, reason] of [[0.05, "Before reach"], [0.15, "Other hand"]]) {
    const rows = trials(0.7007, lead, false);
    assert.equal(rows.length, 2);
    assert.ok(rows.every((r) => r.intersection && r.inWindow && handOverlap(r) === reason));
    assert.equal(reachedOnBothClocks(rows), false);
  }
  const disputed = data.filter((q) => q.clip === 5 && q.pass === 4 && q.kind === "auto" &&
    q.aim === 0.9175833333333334 && q.lead === 0.05 && !q.turn);
  assert.deepEqual(disputed.map((q) => q.intersection), [true, false]);
  assert.ok(disputed[1].distance > 0 && disputed[1].distance < 0.02);
  assert.equal(reachedOnBothClocks(disputed), false);
  const ok = data.filter((q) => q.clip === 5 && q.pass === 4 &&
    q.kind === "auto" && q.aim === 0.9175833333333334 && q.lead === 0.25 && q.turn);
  assert.ok(reachedOnBothClocks(ok));
  assert.ok(ok.every((r) => handOverlap(r) === "One of two"));
  assert.equal(reachedOnBothClocks([ok[0], { ...ok[1], technique: "sky" }]), false);
  assert.equal(reachedOnBothClocks([ok[0], { ...ok[1], blocked: "Hands intersect" }]), false);
  assert.equal(reachedOnBothClocks([ok[0], { ...ok[1], parts: "index02_L" }]), false);
  assert.equal(reachedOnBothClocks([ok[0], { ...ok[1], aim: ok[1].aim + 0.01 }]), false);
  assert.equal(reachedOnBothClocks([ok[0], ok[0]]), false);
  assert.equal(handOverlap({ ...ok[0], parts: "index03_L foreArm_R" }), "Other body part");
});

test("O9's centre bids stop at the first discontinuity in the arm", async () => {
  for (const [name, joint] of [
    ["middle", "hand_L"],
    ["high", "hand_L"],
    ["low", "upperArm_R"],
  ]) {
    for (const hz of [120, 240]) {
      const drill = receivingStation(name);
      const run = await receiveAt(drill, hz, { target: "centre", bake: false });
      assert.equal(run.history.length, Math.round(drill.reachAt * hz) + 2);
      assert.equal(run.shift.kind, "Joint turn needs review");
      assert.equal(run.shift.id, 9);
      assert.equal(run.shift.t, run.history.at(-1).t);
      assert.equal(run.shift.joint, joint);
      assert.ok(run.shift.angle > Math.PI / 2 && run.shift.angle <= Math.PI);
      assert.ok(!run.touch && !run.contact);
      assert.throws(() => attemptedCatch(drill, hz, run), /Incomplete/);
    }
  }
});

test("O6's two low pincers cannot occupy the same space", async () => {
  const drill = receivingStation("low", 6);
  for (const hz of [120, 240]) {
    const run = await receiveAt(drill, hz, { target: "close", bake: false });
    assert.equal(run.history.length, hz === 120 ? 114 : 228);
    assert.equal(run.shift.kind, "Hands intersect");
    assert.equal(run.shift.id, 6);
    assert.deepEqual([run.shift.left, run.shift.right], ["ring03_L", "pinky03_R"]);
    assert.ok(!run.touch && !run.contact);
    assert.throws(() => attemptedCatch(drill, hz, run), /Incomplete/);
  }
});

test("open hands alone can exceed the MyoArm wrist envelope", async () => {
  const station = receivingStation("middle");
  for (const hz of [120, 240]) {
    const run = await receiveAt(station, hz, { target: "open", bake: false });
    const { palms } = run.jumps.at(-1)[0];
    assert.ok(palms[0].bend > Math.PI / 2);
    assert.equal(run.failureCase, "open");
    assert.throws(() => attemptedCatch(station, hz, run), /Incomplete/);
    assert.throws(() => receiveAt(station, hz, { target: "open", review() {} }), /automatic/);
    assert.throws(() => receiveAt(receivingStation("middle", 4), hz, { target: "open" }), /regression/);
    const safe = await receiveAt(receivingStation("middle", 4), hz, { bake: false });
    assert.ok(!safe.shift);
    assert.ok(safe.jumps.every(([q]) => q.palms.every(({ bend }) => bend <= armRange.arms.L.bend)));
  }
});

test("O9 closes both palms on a single order and keeps the upper hand until release", async () => {
  const { rig, h, target, bid } = receiver(9);
  const station = receivingStation("middle");
  const { lead, ...clap } = clapOrder;
  try {
    const { waist, chin } = catchWindow(h, target(0, 1.3));
    const point = target(0, (waist + chin) / 2);
    const incoming = new Vector3(...station.incoming);
    const plate = new Vector3(...station.plate);
    const signal = (request) => bid.request(point, incoming, undefined, undefined, undefined,
      undefined, plate, request);
    assert.throws(() => signal(clap), /automatic/);
    signal({ ...clap, close: false });
    assert.equal(h.catching.kind, "pancake");
    assert.throws(() => signal({ ...clap, close: true, above: "R" }), /Changed clap/);
    signal({ ...clap, close: true });
    assert.equal(h.carrying, false);
    bid.release();
    signal({ ...clap, close: false, above: "R" });
    assert.equal(h.catching.active, true);
    assert.equal(h.carrying, false);
  } finally {
    rig.dispose();
  }
  assert.equal(lead, .1);
  for (const early of [-1, .4])
    assert.throws(() => receiveAt(station, 120, { clap: { ...clap, lead: early } }), /outside/);
  const orders = sweepTable("reports/clap-orders.csv");
  assert.equal(orders.length, 213);
  for (const hz of [120, 240]) {
    const close = await checkClap(hz, clapOrder);
    assert.equal(close.stop, "overlap");
    assert.equal(close.tick, 95 * hz / 120);
    assert.deepEqual([close.leftGap, close.rightGap], [0, 0]);
    assert.ok(close.wrist > .06 && close.wrist < .07 && close.vertical > .05);
    assert.ok(close.aboveL > 0 && close.aboveR < 0 && close.palmL < 0 && close.palmR > 0);
    const late = await checkClap(hz, { ...clap, lead: 11 / 120 });
    assert.ok(late.leftGap > 0 && late.rightGap === 0);
    for (const trial of [close, late]) {
      const match = orders.filter((r) => r.hz === hz && r.angle === 0 && r.above === "L" &&
        r.guide === "plate" && r.depth === -.25 && r.spread === 0 && r.lead === trial.lead);
      assert.deepEqual(match, [{ ...trial, left: null, right: null }]);
    }
  }
  const clash = await checkClap(120, { ...clapOrder, depth: -.5, spread: .25, above: "R" });
  assert.deepEqual([clash.tick, clash.stop, clash.left, clash.right],
    [92, "Hands intersect", "index03_L", "middle02_R"]);
});

test("a moving rim may meet only one hand and can pass without either hand", async () => {
  const trials = drillEvidence();
  assert.equal(trials.length, 12);
  for (const { summary: row, record, arrival } of trials) {
    const { name, hz, tick, parts } = row;
    assert.deepEqual([row.technique, row.hands], expected[name]);
    assert.equal(record.length, tick + 1);
    assert.equal(row.intersection, name !== "wide");
    assert.ok(row.handGap > 0);
    const touch = record.at(-1).warnings;
    if (name === "wide") {
      assert.deepEqual(touch, []);
      assert.equal(row.stopAt, null);
      assert.equal(arrival, null);
      assert.equal(row.sphereAt, null);
      assert.ok(row.wrist > 0.8);
    } else {
      assert.ok(row.sphereAt <= row.stopAt && row.stopAt === row.t);
      assert.deepEqual(touch, [{ ids: [9] }]);
      const hands = new Set(parts.split(" ").map((part) => part.slice(-2)));
      const sides = name === "high" || name === "middle" ? ["_R", "_L"] :
        name === "low" && hz === 120 ? ["_L", "_R"] : [name === "right" ? "_R" : "_L"];
      assert.deepEqual(hands, new Set(sides));
      assert.equal(row.leftGap === 0, hands.has("_L"));
      assert.equal(row.rightGap === 0, hands.has("_R"));
      const timing = sweepTable("reports/catch-rim-closure.csv").filter((r) => r.name === name && r.hz === hz);
      assert.throws(() => handArrival(row, timing.slice(1)), /Missing hand/);
      for (const hand of ["L", "R"])
        assert.throws(() => handArrival(row, timing.map((r) =>
          r.hand === hand ? { ...r, tick: tick + 1 } : r)), /Invalid hand/);
      if (hz === 240 || name === "low" || name === "high") {
        assert.deepEqual(arrival, { uncertain: true });
      } else {
        assert.equal(arrival.first.hand, sides[0].at(-1));
        if (name === "middle") {
          assert.equal(arrival.next.hand, "L");
          assert.ok(arrival.next.start - arrival.first.end > 0.0007);
          assert.ok(arrival.next.end - arrival.first.start < 0.0011);
        } else assert.equal(arrival.next, undefined);
      }
    }
    assert.ok(record.every((r) => r.pairs === 1 && r.rim));
    if (hz === 240 && name === "middle") {
      const film = await stationFilm({ ...row, film: await drillFilm({ summary: row, record }) });
      assert.equal(film.history.at(-1).t, row.t);
      assert.equal(film.poses.length, row.tick + 1);
      const { toDisc, bend } = film.history.at(-1);
      assert.equal(toDisc[0], 0);
      assert.equal(toDisc[1], 0);
      assert.ok(film.history.at(-2).toDisc.every((gap) => gap > 0));
      assert.deepEqual(bend, [row.bendL, row.bendR]);
      const bad = structuredClone(record);
      bad[1].stamp = bad[0].stamp;
      await assert.rejects(drillFilm({ summary: row, record: bad }), /outside its rim review/);
    }
  }
  const first = sweepTable("reports/catch-rim-intervals.csv")[0];
  assert.throws(() => verdicts([{ ...first, handsClear: null }], [], 120, true, true), /interval/);
  assert.throws(() => verdicts([first], [], 120, true, false), /interval/);
});
