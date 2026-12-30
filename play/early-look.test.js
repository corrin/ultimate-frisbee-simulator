import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { csvParse, autoType, group } from "d3";
import launches from "../examples/early-openings.json" with { type: "json" };
import { firstLeft, firstRight, checkLeft, checkRight } from "./read-player.js";
import { lookOptions, laterPairs } from "./early-look.js";
import { openPass, readPass } from "./read-pass.js";
import { positionFrame } from "./approach-vector.js";
import { passage } from "./recording.js";

test("the earlier shoulder check changes the first miss and keeps the closing cue", () => {
  for (const [first, regular, side] of [
    [firstLeft, checkLeft, "left"],
    [firstRight, checkRight, "right"],
  ]) {
    const a = {},
      b = {};
    const expose = (span) => ({ disc: span ? { x: 480, y: 320, span } : null });
    assert.equal(first(expose(), [], a).look, side);
    assert.equal(regular(expose(), [], b).look, "hold");
    for (const span of [null, 55, 91, 113, 144, 140, 109, 95]) {
      const action = first(expose(span), [], a);
      assert.deepEqual(action, regular(expose(span), [], b));
      if (span === 113) assert.equal(action.reach, true);
      if (span === 95) assert.equal(action.move, "continue");
    }
  }
});

test("O10’s third look in the frame 21 forehand is rate sensitive even without a defender", async () => {
  const request = positionFrame(
    passage({ source: "2_5", start: 19, end: 21 }),
    2,
  );
  const opening = openPass(request, launches[21].forehand);
  opening.start.players = opening.start.players.filter((p) => p.id === 10);
  for (const hz of [120, 240]) {
    const trial = await readPass(opening, {
      ...lookOptions("firstRight"),
      dt: 1 / hz,
      duration: 0.45,
    });
    assert.equal(trial.decisions.length, 8);
    const [first, second, third] = trial.decisions.slice(-3);
    assert.equal(first.visual.disc.span, 165);
    assert.ok(second.visual.disc.span > first.visual.disc.span);
    assert.equal(third.delivered, 0.45);
    if (hz === 120) {
      assert.deepEqual(third.visual.disc, { x: 905, y: 12, span: 214 });
      assert.equal(third.action.move, "pursue");
    } else {
      assert.equal(third.visual.disc, null);
      assert.equal(third.action.move, "continue");
    }
  }
});

test("all 80 glance comparisons respect D8 and O14 contact", () => {
  const results = csvParse(
    readFileSync("reports/early-look.csv", "utf8"),
    autoType,
  );
  assert.equal(results.length, 80);
  const variants = group(results, (r) => [r.frame, r.flight, r.hz].join(" "));
  assert.equal(variants.size, 16);
  for (const runs of variants.values()) {
    assert.equal(new Set(runs.map((r) => r.strategy)).size, 5);
    for (const k of [
      "status",
      "cameraRms",
      "cameraEnd",
      "cameraGround",
      "requestMiss",
    ]) {
      assert.equal(new Set(runs.map((r) => r[k])).size, 1);
    }
    for (const r of runs) {
      assert.ok(r.requestMiss < 1e-10);
      assert.equal(r.status, "contact");
      assert.equal(r.contactPair, "8 14");
      assert.equal(r.reason, r.frame === 18 ? "Review contact" : "Body intersection");
      if (r.frame === 18)
        assert.equal(r.contact, r.hz === 120 ? 20 / 120 : 39 / 240);
      if (r.frame !== 18) {
        assert.equal(r.seen, 0);
        assert.equal(r.path, null);
        assert.equal(r.o10Position, null);
      }
      assert.equal(r.touch, null);
    }
  }
});

test("changing the first check affects only O10 at delivery and never advances the camera", async () => {
  const req = positionFrame(passage({ source: "2_5", start: 16, end: 18 }), 2);
  const opening = openPass(req, launches[18].forehand);
  const run = await readPass(opening, {
    ...lookOptions("firstRight"),
    duration: 0.2,
  });
  const logs = group(run.decisions, (d) => d.id);
  assert.deepEqual(run.contact.ids, [8, 14]);
  assert.equal(run.contact.t, 20 / 120);
  assert.equal(logs.size, 14);
  for (const [id, entries] of logs) {
    const memory = {};
    const rule = id === 10 ? firstRight : checkLeft;
    assert.equal(entries.length, 2);
    assert.ok(entries.every((d) => d.delivered < run.contact.t));
    for (const { action, visual, audible, delivered, captured } of entries) {
      assert.ok(Math.abs(delivered - captured - 0.1) < 1e-9);
      assert.deepEqual(Object.keys(visual), ["disc"]);
      assert.deepEqual(audible, []);
      assert.deepEqual(action, rule(visual, [], memory));
    }
  }
  assert.equal(logs.get(10)[0].action.look, "right");
  assert.equal(logs.get(10)[0].delivered, 0.1);
});

test("a grounded earlier backhand has no late RMS at either rate", () => {
  const marks = csvParse(
    readFileSync("reports/early-checks.csv", "utf8"),
    autoType,
  );
  for (const hz of [120, 240]) {
    const early = laterPairs(launches[18].backhand, 18, 1 / hz, marks);
    assert.ok(early.cameraGround > 0 && early.cameraGround < 1.6);
    assert.equal(early.cameraRms, undefined);
    const last = laterPairs(launches[25].backhand, 25, 1 / hz, marks);
    assert.ok(last.cameraRms > 0 && Number.isFinite(last.cameraEnd));
    assert.throws(
      () => laterPairs(launches[25].backhand, 25, 1 / hz, marks.slice(1)),
      /Incomplete/,
    );
  }
});
