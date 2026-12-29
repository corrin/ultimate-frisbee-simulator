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

test("D9 and airborne O10 stop at first contact on the 240 Hz backhand", async () => {
  const opening = openPass(request, openings.backhand);
  opening.start.players = opening.start.players.filter(
    (p) => p.id === 9 || p.id === 10,
  );
  const result = await readPass(opening, jumpOptions("firstRight", 0.8, 240));
  assert.deepEqual(result.contact.ids, [9, 10]);
  assert.equal(result.contact.t, 245 / 240);
  assert.equal(result.history.at(-1).t, result.contact.t);
  assert.equal(result.jumps.length, result.history.length);
  assert.ok(result.decisions.every((d) => d.delivered < result.contact.t));
  assert.equal(result.ground, undefined);
  assert.equal(result.touch, undefined);
  assert.deepEqual(result.landing, []);
});

test("all jumps retain the matched ground control and withhold the tag after a collision", () => {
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
    assert.equal(control.tagLift, 0);
    for (const r of trial) {
      assert.ok(r.openingMiss < 1e-10);
      assert.equal(r.possibleTouch, null);
      assert.equal(r.shift, null);
      assert.equal(r.rising, false);
      assert.equal(r.spans, r.airtimeSamples);
      if (r === control) continue;
      assert.ok(r.takeoff > r.jumpAt && r.takeoff < r.jumpAt + 0.15);
      assert.equal(r.airChange, 0);
      if (r.flight === "backhand" && r.hz === 240) {
        assert.equal(r.contactPair, "9 10");
        assert.equal(r.stopped, r.contact);
        assert.ok(r.through < r.stopped && r.stopped < 1.2);
        for (const key of [
          "ground",
          "land",
          "tagPosition",
          "tagWrist",
          "tagLift",
          "tagDisc",
          "discHeight",
        ])
          assert.equal(r[key], null);
      } else {
        assert.equal(r.landState, "landing");
        assert.ok(r.land > r.lastAir);
        assert.equal(r.through, 1.2);
        assert.ok(r.tagPosition > control.tagPosition);
        if (r.flight === "forehand") assert.ok(r.minWrist < control.minWrist);
      }
    }
  }
});

test("no receipt statistics can be computed from a disputed opening", () => {
  assert.throws(
    () => reviewJump({ contact: { t: 0 }, jumps: [], landing: [] }),
    /No clear/,
  );
});
