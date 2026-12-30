import { test } from "node:test";
import assert from "node:assert/strict";
import { max, min, minIndex, quantile } from "d3";
import { passage } from "./recording.js";
import { run, withLeadIn } from "./run.js";
import { gripRelease, gripStops } from "./hands.js";
import { lineup } from "./disc.js";
import { cutterLead, defensiveLead } from "./pace-orders.js";
import { laneTurns } from "./lane-turns.js";
import { d10Approach, transfer } from "./check-lead.js";
import { capturePass, contest, possessionReview } from "./contest.js";
import play from "../examples/lane.json" with { type: "json" };
import prefix from "../examples/lead-in.json" with { type: "json" };

const plan = withLeadIn(play, prefix);
const pair = (players) => players.filter((p) => p.id === 3 || p.id === 10);
const gap = ([a, b]) => Math.hypot(a.x - b.x, a.y - b.y);
const recording = passage({ ...play, start: prefix.start });
const start = { ...recording[0], t: (prefix.start - play.start) / 10 };

test("D10's inferred jog avoids overlap but a cut impulse excludes the draw", () => {
  const lead = defensiveLead(recording.slice(0, 11), prefix);
  assert.deepEqual(
    lead.moves,
    prefix.moves.map((m) => (m[1] === 10 ? [...m.slice(0, 4), "jog"] : m)),
  );
  assert.throws(() => defensiveLead(recording, prefix), /one second/);
  const input = withLeadIn(play, lead);
  const result = run(start, input, gripRelease);
  assert.equal(result.event.kind, "Offensive reach");
  assert.deepEqual(result.event.ids, [2]);
  assert.equal(result.review, undefined);
  assert.equal(result.cutExits[0].id, 5);
  assert.equal(result.cutExits[0].t, 20 / 120);
  const trace = capturePass(start, input, gripRelease);
  const draw = contest(trace, 394065380);
  assert.equal(draw.holder, 2);
  assert.equal(draw.t, result.event.t);
  assert.equal(possessionReview(trace, draw), "cut impulse");
});

test("the frame 131 gap warning coincides with excessive approach speed", () => {
  const rows = d10Approach();
  assert.equal(rows.length, 80);
  const [run, stops, jog] = rows.filter((r) => r.frame === 131);
  assert.equal(run.recordedSpeed.toFixed(2), "3.34");
  assert.equal(run.speed.toFixed(2), "5.56");
  assert.equal(stops.speed, run.speed);
  assert.equal(jog.speed.toFixed(2), "3.72");
  assert.ok(run.headingError < 2 && jog.headingError < 2);
});

test("clip 3 frame 174 retains entry but loses spacing on the turn", () => {
  const [run, jog] = transfer(
    { clip: 3, frame: 174, variant: "turn", holder: 5, id: 7 },
    [],
  );
  for (const r of [run, jog]) {
    assert.equal(r.entry, 1.5);
    assert.ok(r.cutExits > 0);
    assert.equal(r.shifts, 0);
  }
  assert.equal(run.contact, undefined);
  assert.equal(jog.contact, 83 / 120);
  assert.ok(jog.defenseP95 < run.defenseP95);
  assert.equal(run.gapError.toFixed(3), "0.119");
  assert.equal(jog.gapError.toFixed(3), "0.778");
});

// Replay only the two runners, without the thrower, disc or catch draws.
function isolated(players, stops, dt, ticks, input = plan) {
  const team = lineup({ players }, true, undefined, stops);
  const path = [team.read()];
  const impacts = [];
  for (let i = 0; i < ticks; i++) {
    const t = start.t + i * dt;
    const orders = path[i].map(({ id }) => {
      const [, , targetX, targetZ, mode] = input.moves.findLast(
        ([at, runner]) => runner === id && at <= t,
      );
      return { id, targetX, targetZ, mode };
    });
    team.advance(orders, dt);
    path.push(team.read());
    if (team.takeHits().length) impacts.push(i + 1);
  }
  return { path, impacts };
}

test("O2 misses the direct route by the same amount with and without traffic", () => {
  assert.deepEqual(cutterLead(recording.slice(0, 11), prefix, 2), prefix);
  const cutter = (players) => players.find((p) => p.id === 2);
  const full = [];
  run(start, plan, gripRelease, {
    samplePlayers: (t, players) => full.push(cutter(players)),
  });
  const { path } = isolated(
    [cutter(start.players)],
    [2],
    gripRelease.dt,
    full.length - 1,
  );
  const changes = full.map((p, i) => gap([p, path[i][0]]));
  assert.equal(max(changes), 0);
  const errors = recording
    .slice(10)
    .map((f, i) => gap([cutter(f.players), path[(i + 10) * 12][0]]));
  assert.equal(
    errors.findIndex((d) => d > 0.5),
    3,
  );
  assert.equal(quantile(errors, 0.95).toFixed(3), "1.150");
});

test("the O2 turn meets D1 in isolation and the recorded D1 bend clears it", () => {
  const players = start.players.filter((p) => p.id === 1 || p.id === 2);
  const moving = withLeadIn(
    play,
    defensiveLead(recording.slice(0, 11), prefix),
  );
  for (const both of [false, true]) {
    const input = laneTurns(moving, both);
    const { impacts } = isolated(players, [1, 2], gripStops.dt, 336, input);
    const full = run(start, input, gripStops);
    if (both) {
      assert.deepEqual(impacts, []);
      assert.equal(full.event.kind, "Offensive reach");
      assert.deepEqual(full.event.ids, [2]);
    } else {
      assert.equal(impacts[0], 191);
      assert.deepEqual(full.event.ids, [1, 2]);
      assert.equal(
        Math.round((full.event.t - start.t) / gripStops.dt),
        impacts[0],
      );
    }
  }
});

test("O7's inferred jog improves the path but crosses the target too early", () => {
  const [direct, , gait] = transfer(
    { clip: 3, frame: 174, variant: "direct", holder: 5, id: 7 },
    [],
    true,
  );
  assert.equal(gait.gait, "jog");
  assert.ok(gait.cutterP95 < direct.cutterP95);
  assert.deepEqual(
    [direct.entry, gait.entry, gait.recordedEntry],
    [1.5, 1.1, 1.4],
  );
  assert.equal(gait.contact, undefined);
});

test("O3 and D10 collide without traffic despite recorded clearance", () => {
  const observed = recording.map((f) => gap(pair(f.players)));
  assert.equal(min(observed).toFixed(3), "1.568");
  assert.equal(observed[146 - prefix.start].toFixed(3), "2.625");
  for (const engine of [gripRelease, gripStops]) {
    const full = [];
    const result = run(start, plan, engine, {
      samplePlayers: (t, players) => full.push(pair(players)),
    });
    const braking = engine === gripStops;
    const { path, impacts } = isolated(
      pair(start.players),
      braking ? [3, 10] : [],
      engine.dt,
      full.length - 1,
    );
    const tick146 = Math.round((146 - prefix.start) / (10 * engine.dt));
    for (const trace of [full, path]) {
      assert.equal(gap(trace[tick146]).toFixed(3), braking ? "1.245" : "0.630");
      if (braking) {
        assert.equal(min(trace, gap).toFixed(4), "0.9195");
      } else {
        assert.equal(minIndex(trace, gap), 312);
        assert.equal(min(trace, gap).toFixed(4), "0.6300");
      }
    }
    if (braking) {
      assert.deepEqual(impacts, []);
      assert.equal(result.review, undefined);
    } else {
      assert.deepEqual(impacts, [312]);
      assert.equal(result.event.kind, "Review contact");
      assert.deepEqual(result.event.ids, [3, 10]);
      assert.equal(result.event.t, start.t + 312 * engine.dt);
      assert.ok(result.event.t < result.diagnosticReach.t);
    }
  }
});

test("the solo routes close too early before D10 plants", () => {
  for (const stops of [[], [3, 10]]) {
    const stride = Math.round(0.1 / gripRelease.dt);
    const runners = pair(start.players).map((player) =>
      isolated([player], stops, gripRelease.dt, (146 - prefix.start) * stride),
    );
    const solo = (i) => runners.map((r) => r.path[i * stride][0]);
    const deficits = recording
      .slice(0, 147 - prefix.start)
      .map((f, i) => gap(pair(f.players)) - gap(solo(i)));
    const firstShort = deficits.findIndex((d) => d > 0.5);
    assert.equal(prefix.start + firstShort, 131);
    assert.equal(deficits[firstShort].toFixed(3), "0.823");
    const i = 146 - prefix.start;
    assert.equal(gap(solo(i)).toFixed(3), stops.length ? "1.245" : "0.598");
    const errors = solo(i).map((p) =>
      gap([p, recording[i].players.find((q) => q.id === p.id)]).toFixed(3),
    );
    assert.deepEqual(
      errors,
      stops.length ? ["0.412", "1.785"] : ["0.472", "2.539"],
    );
  }
});
