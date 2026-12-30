import { test } from "node:test";
import assert from "node:assert/strict";
import { group } from "d3";
import { passage } from "./recording.js";
import { airborneRequest } from "./airborne.js";
import { readPass, openPass } from "./read-pass.js";
import { checkLeft } from "./read-player.js";
import { cutReview, matchPair, mockCuts } from "./cut-in-flight.js";
import openings from "../examples/airborne-openings.json" with { type: "json" };

const script = passage({ source: "2_5", start: 17, end: 37 });
const request = airborneRequest(passage({ source: "2_5", start: 15, end: 17 }));
const { disc } = openings.find(
  (s) => s.clip === 5 && s.pass === 1 && s.frame === 17,
).fits.forehand;
const start = openPass(request, disc);
const pair = matchPair(request.players, 10);

test("a mock turn applies only to its assigned players, within the current cut", () => {
  assert.deepEqual(pair, { receiver: 10, defender: 9 });
  assert.equal(mockCuts(script, pair, "free"), undefined);
  assert.throws(() => matchPair(request.players, 9), /receiver/);
  assert.throws(() => mockCuts(script, pair, "coach"), /assignment/);
  const altered = structuredClone(script);
  altered[10].players.find((p) => p.id === 10).x += 10;
  const both = mockCuts(script, pair, "pair"),
    changed = mockCuts(altered, pair, "pair");
  assert.deepEqual([...both(0).keys()], [9, 10]);
  assert.deepEqual(Object.keys(both(0).get(10)), ["x", "y", "speed"]);
  assert.deepEqual(both(0.499), changed(0.499));
  assert.notDeepEqual(both(0.5).get(10), changed(0.5).get(10));
  assert.deepEqual(both(0.5).get(9), changed(0.5).get(9));
  assert.deepEqual(both(1.5), changed(1.5));
  assert.deepEqual([...mockCuts(script, pair, "defender")(0).keys()], [9]);
  assert.deepEqual([...mockCuts(script, pair, "receiver")(0).keys()], [10]);
  const short = mockCuts(script.slice(0, 8), pair, "pair");
  assert.ok(short(0.69));
  assert.equal(short(0.7), undefined);
  assert.equal(both(2), undefined);
  assert.equal(both(-0.01), undefined);
});

test("a cut cannot change the entry, the launch or the player's decision inputs", async () => {
  const run = (cutRequest) =>
    readPass(start, { policy: "left", duration: 0.2, cutRequest });
  const free = await run();
  const paired = await run(mockCuts(script, pair, "pair"));
  assert.deepEqual(paired.history[0], free.history[0]);
  assert.deepEqual(
    paired.history.map((h) => h.disc),
    free.history.map((h) => h.disc),
  );
  assert.notDeepEqual(
    paired.history.at(-1).players,
    free.history.at(-1).players,
  );
  const logs = group(paired.decisions, (d) => d.id);
  assert.equal(logs.size, 14);
  for (const log of logs.values()) {
    const memory = {};
    assert.equal(log[0].delivered, 0.1);
    for (const { visual, audible, action } of log) {
      assert.deepEqual(Object.keys(visual), ["disc"]);
      if (visual.disc)
        assert.deepEqual(Object.keys(visual.disc), ["x", "y", "span"]);
      assert.deepEqual(audible, []);
      assert.deepEqual(action, checkLeft(visual, audible, memory));
    }
  }
});

test("a request to reverse cannot reverse O10 on the first step", async () => {
  const launch = request.players.find((p) => p.id === 10);
  const reverse = {
    x: launch.x - 100 * launch.vx,
    y: launch.y - 100 * launch.vy,
    speed: 100,
  };
  const first = (id, cut) =>
    readPass(start, {
      duration: 1 / 120,
      cutRequest: () => new Map([[id, cut]]),
    });
  const { history } = await first(10, reverse);
  const next = history[1].players.find((p) => p.id === 10);
  assert.ok(next.vx * launch.vx + next.vy * launch.vy > 0);
  assert.ok(Math.hypot(next.vx, next.vy) < 100);
  await assert.rejects(first(15, reverse), /Invalid mock cut/);
  await assert.rejects(
    first(10, { ...reverse, speed: NaN }),
    /Invalid mock cut/,
  );
});

test("only matched clear samples of the opening pair contribute to spacing", () => {
  const player = (id, x, refX, t) => ({
    id,
    t,
    x,
    y: 0,
    refX,
    refY: 0,
    positionError: Math.abs(x - refX),
  });
  const rows = [
    player(10, 0, 1, 0.1),
    player(9, 3, 3, 0.1),
    player(4, 1, 1, 0.1),
    player(10, 9, 0, 0.2),
  ];
  const metrics = cutReview(rows, pair, 0.1);
  assert.equal(metrics.gap, 3);
  assert.equal(metrics.recordedGap, 2);
  assert.equal(metrics.gapError, 1);
  assert.equal(metrics.receiveLast, 1);
  assert.equal(cutReview(rows, pair, 0).gap, undefined);
  assert.throws(() => cutReview(rows, pair, 0.2), /Unmatched/);
});
