import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { csvParse, autoType, group } from "d3";
import openings from "../examples/clip5-airborne.json" with { type: "json" };
import { positionFrame } from "./approach-vector.js";
import { passage } from "./recording.js";
import { openPass, readPass } from "./read-pass.js";
import { jumpOptions, reviewJump } from "./receiver-jump.js";

const request = positionFrame(
  passage({ source: "2_5", start: 23, end: 25 }),
  2,
);

test("an external O10 jump request carries only the current order", async () => {
  const order = jumpOptions("firstRight", 0.8, 240);
  assert.equal(order.jumpRequest(0.8), 10);
  for (const i of [0, 191, 193, 240])
    assert.equal(order.jumpRequest(i / 240), undefined);
  assert.throws(() => jumpOptions("left", 0.83, 120), /Unknown/);
  assert.throws(() => jumpOptions("left", 0.8, 60), /Unknown/);
  const entry = openPass(request, openings.forehand);
  entry.start.players = entry.start.players.filter((p) => p.id === 10);
  const trial = await readPass(entry, order);
  const noJump = await readPass(entry, {
    ...jumpOptions("firstRight", null, 240),
    duration: 0.8,
  });
  assert.deepEqual(
    trial.decisions.filter((d) => d.delivered <= 0.8),
    noJump.decisions,
  );
  assert.deepEqual(trial.history.slice(0, 193), noJump.history);
  const air = trial.jumps.flat().filter((p) => p.airborne);
  assert.ok(air.length && air[0].t > 0.8 && air.at(-1).t === trial.ground);
  const motion = [...air, ...trial.landing.flatMap((f) => f.players)];
  const land = motion.pop();
  assert.equal(land.state, "landing");
  assert.equal(land.airborne, false);
  assert.ok(land.t > trial.ground && trial.history.at(-1).t === trial.ground);
  assert.ok(trial.decisions.every((d) => d.delivered < trial.ground));
  for (const [i, p] of motion.entries()) {
    assert.equal(p.airborne, true);
    assert.equal(p.vx, air[0].vx);
    assert.equal(p.vy, air[0].vy);
    if (i) assert.ok(p.vertical < motion[i - 1].vertical);
  }
});

for (const [hz, tick] of [[120, 91], [240, 230]])
test("D9's cut invalidates the two-player jump trial at " + hz + " Hz", async () => {
  const opening = openPass(request, openings.backhand);
  opening.start.players = opening.start.players.filter(
    (p) => p.id === 9 || p.id === 10,
  );
  const result = await readPass(opening, jumpOptions("firstRight", 0.8, hz));
  assert.equal(result.contact, undefined);
  assert.equal(result.shift.id, 9);
  assert.equal(result.shift.kind, "Cut impulse");
  assert.ok(result.shift.delta > 0.2);
  assert.equal(result.shift.t, tick * (1 / hz));
  assert.equal(result.jumps.at(-1).find((p) => p.id === 10).airborne, hz === 240);
  assert.ok(result.shift.t < 237 / 240);
  assert.equal(result.history.at(-1).t, result.shift.t);
  assert.equal(result.jumps.length, result.history.length);
  assert.ok(result.decisions.every((d) => d.delivered < result.shift.t));
  assert.equal(result.ground, undefined);
  assert.equal(result.touch, undefined);
  assert.deepEqual(result.landing, []);
});

test("D8 and O14 stop the full roster before any of the jump requests", () => {
  const runs = csvParse(
    readFileSync("reports/receiver-jump.csv", "utf8"),
    autoType,
  );
  assert.equal(runs.length, 32);
  const matched = group(runs, (r) => [r.hz, r.shoulder, r.flight].join("/"));
  assert.equal(matched.size, 8);
  for (const trial of matched.values()) {
    assert.deepEqual(
      new Set(trial.map((r) => r.jumpAt)),
      new Set([null, 0.7, 0.8, 0.9]),
    );
    const control = trial.find((r) => r.jumpAt === null);
    assert.equal(control.takeoff, null);
    assert.equal(control.tagLift, null);
    for (const r of trial) {
      assert.ok(r.openingMiss < 1e-10);
      assert.equal(r.possibleTouch, null);
      assert.equal(r.shift, null);
      assert.equal(r.rising, false);
      assert.equal(r.spans, r.airtimeSamples);
      assert.equal(r.contactPair, "8 14");
      assert.equal(r.reason, "Body intersection");
      assert.equal(r.stopped, r.contact);
      assert.equal(r.stopped, control.stopped);
      assert.ok(r.through < r.stopped && r.stopped < 0.1);
      for (const key of [
        "takeoff",
        "airChange",
        "path",
        "gapError",
        "ground",
        "land",
        "tagPosition",
        "tagWrist",
        "tagLift",
        "tagDisc",
        "discHeight",
      ])
        assert.equal(r[key], null);
    }
  }
});

test("no receipt statistics can be computed from a disputed opening", () => {
  assert.throws(
    () => reviewJump({ contact: { t: 0 }, jumps: [], landing: [] }),
    /No clear/,
  );
});
