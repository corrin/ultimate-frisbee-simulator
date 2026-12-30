import { test } from "node:test";
import { straight, splits } from "./straight.js";
import { freshCut } from "./drills.js";
import { repeats, shuttle } from "./repeats.js";
import { angleError, compareTurn, turn } from "./turn.js";
import assert from "node:assert/strict";
import { components, arrival, standing, standingReach } from "./disc.js";
import prefix from "../examples/lead-in.json" with { type: "json" };
import { lineups, passage } from "./recording.js";
import { run, cover, withLeadIn } from "./run.js";
import { score } from "./score.js";
import { pauseFrame, sprintStart } from "./o9.js";
import play from "../examples/lane.json" with { type: "json" };
import bends from "../examples/bend-orders.json" with { type: "json" };
import { route, bend } from "./bends.js";
import { aroundO11, assistedChase } from "./lane-fixtures.js";
import { watchCover, catchScreen } from "./contact.js";

const reference = passage(play);
const start = reference[0];
const original = run(start, play);

test("a sprint through a stationary thrower cannot cross the pivot", () => {
  const pivot = { id: 7, team: 0, x: 40, y: 20 };
  const team = components.lineup({
    holder: 7,
    players: [pivot, { id: 1, team: 1, x: 36, y: 20 }],
  });
  let closest = Infinity;
  for (let step = 0; step < 240; step++) {
    team.advance(
      [
        { id: 7, mode: "idle" },
        { id: 1, targetX: 44, targetZ: 20, mode: "sprint" },
      ],
      components.dt,
    );
    const [holder, mark] = team.read();
    assert.deepEqual([holder.x, holder.y], [40, 20]);
    closest = Math.min(
      closest,
      Math.hypot(mark.x - holder.x, mark.y - holder.y),
    );
    assert.ok(closest > holder.radius + mark.radius - 0.02);
  }
  assert.ok(closest < 1);
});

test("D5 meets O11 before the throw across all cover times", () => {
  for (const movement of [standing, arrival]) {
    for (let i = 0; i < 18; i++) {
      const result = run(start, cover(play, i / 10), movement);
      assert.equal(result.event.kind, "Review contact");
      assert.deepEqual(result.event.ids, [5, 11]);
      assert.equal(result.event.t, 0.65);
      assert.ok(result.event.t < play.pass.at);
      assert.equal(score(reference, result).consistent, false);
    }
  }
});

test("contact before reach blocks a lane outcome even between replay samples", () => {
  const outcomes = Array.from({ length: 18 }, (_, i) =>
    run(start, cover(aroundO11, i / 10), standing),
  );
  assert.equal(
    outcomes.map((r) => r.event.kind[0]).join(""),
    "RRRRRRRRRROOOOOOOO",
  );
  for (const result of outcomes.filter(
    (r) => r.event.kind === "Review contact",
  )) {
    assert.deepEqual(result.event.ids, [1, 2]);
    assert.ok(result.event.t <= result.diagnosticReach.t);
    assert.equal(score(reference, result).consistent, false);
  }
  assert.ok(outcomes[0].event.t % 0.1 > 0.001);
});

test("an impact signal survives separation within a single step", () => {
  const engine = {
    ...standing,
    lineup(initial) {
      const team = standing.lineup(initial);
      let step = 0;
      return {
        ...team,
        takeHits: () => (step++ === 1 ? [{ a: 1, b: 2, impact: 1 }] : []),
      };
    },
  };
  const result = run(start, aroundO11, engine);
  assert.equal(result.event.kind, "Review contact");
  assert.equal(result.event.t, standing.dt);
  assert.deepEqual(result.diagnosticReach, run(start, aroundO11, standing).event);
});

test("review keeps pre-throw picks distinct from conditional receiving fouls", () => {
  for (const i of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
    const scenario = cover(aroundO11, i / 10);
    const result = run(start, scenario, standing, { inspect: true });
    const { review, event, impacts } = result;
    assert.equal(event.kind, "Review contact");
    assert.equal(impacts.length, 1);
    assert.equal(impacts[0].t, event.t);
    const j = review.ticks.findIndex((f) => f.t === event.t);
    assert.ok(j > 0);
    assert.ok(Math.abs(review.ticks[j - 1].t + standing.dt - event.t) < 1e-9);
    assert.deepEqual(
      review.ticks[j].players.map((p) => p.id),
      [1, 2],
    );
    assert.deepEqual(review.pickMatchups, []);
    if (i < 8) assert.equal(review.catchScreen, undefined);
    else {
      assert.equal(review.catchScreen.ifIncomplete, "foul");
      assert.equal(review.catchScreen.receiver, 2);
      assert.equal(
        Math.round(review.catchScreen.age * 1000),
        i === 8 ? 192 : 25,
      );
    }
    assert.deepEqual(result.frames, run(start, scenario, standing).frames);
  }
});

test("a D1 pick needs a separate matchup and a continuous costly obstruction", () => {
  const body = (id, team, x) => ({
    id,
    team,
    pos: { x, z: 0 },
    vel: { x: 3, z: 0 },
    radius: 0.32,
  });
  const players = [
    body(1, 1, 0),
    body(2, 0, 0.63),
    body(4, 0, 2),
    body(7, 0, 4),
  ];
  const watch = watchCover(
    {
      players,
      get: (id) => players.find((p) => p.id === id),
      isAvailable: () => true,
    },
    7,
  );
  watch.sample();
  players[1].pos.x = 1;
  watch.sample();
  players[1].pos.x = 0.62;
  players[0].vel.x = 2;
  players[2].pos.x = 2.4;
  watch.sample();
  assert.equal(watch.candidates.size, 0);
  players[0].vel.x = 1;
  players[2].pos.x = 2.8;
  watch.sample();
  assert.deepEqual([...watch.candidates], [4]);
});

test("catch review uses the strongest recent opposing impact and requires a nearby receiver", () => {
  const receiver = start.players.find((p) => p.id === 2);
  const hits = [
    { t: 0.81, a: 2, b: 1, impact: 2 },
    { t: 0.95, a: 1, b: 2, impact: 0.9 },
    { t: 1, a: 2, b: 4, impact: 4 },
  ];
  const check = (t, disc = receiver) =>
    catchScreen(start.players, disc, hits, t, receiver.team);
  assert.equal(check(1).impact, 2);
  assert.equal(check(1.02), undefined);
  assert.equal(check(1, { x: 0, y: 0 }), undefined);
});

test("the bend experiment leaves simulation in charge of O4 and respects a D1 override", () => {
  const scenario = { ...play, moves: bends };
  const peak = (r) =>
    Math.abs(bend(route(r.frames.slice(0, reference.length), 4)).offset);
  assert.ok(peak(run(start, play, standing)) < 1e-6);
  const simulated = peak(run(start, scenario, standing));
  assert.ok(simulated > 0.5 && simulated < peak({ frames: reference }));
  assert.equal(
    cover(scenario, 0.2).moves.some(([at, id]) => id === 1 && at > 0.2),
    false,
  );
});

test("a missing or nonfinite sample cannot silently improve a replay score", () => {
  const broken = structuredClone(original);
  broken.frames[5].players[0].x = NaN;
  assert.throws(() => score(reference, broken), /Invalid player/);
  broken.frames[5].t = NaN;
  assert.throws(() => score(reference, broken), /clock/);
  broken.frames.length = 10;
  assert.throws(() => score(reference, broken), /Incomplete playback/);
});

test("lineup rejects duplicated identities, missing positions and conflicting possession", () => {
  const rows = start.players.map(({ id, x, y, team }) => ({
    frame: 0,
    id,
    x,
    y,
    class: team ? "defense" : "offense",
    holder: id === 7,
  }));
  assert.deepEqual(lineups(rows, 0, 0), [start]);
  for (const invalid of [
    { id: 2 },
    { x: null },
    { y: NaN },
    { class: "unknown" },
    { holder: true },
  ]) {
    const bad = structuredClone(rows);
    Object.assign(bad[0], invalid);
    assert.throws(() => lineups(bad, 0, 0), /lineup|holders/);
  }
});

test("reversals just across the heading seam are comparable", () => {
  assert.equal(angleError(-179, 179), 2);
  assert.equal(angleError(180, -180), 0);
  assert.equal(angleError(-90, 90), 180);
});

test("a runner still moving at timeout has no exact stop", () => {
  const result = straight(6.31, false, () => {
    let x = 0,
      speed = 0;
    return {
      step(order) {
        speed = order.brake ? 0.05 : order.speed;
        x += speed / 120;
      },
      read: () => ({ x, speed }),
    };
  });
  assert.ok(result.near > 0);
  assert.equal(result.stopTime, null);
});

test("straight gates separate approach speed from braking and backpedal", () => {
  const gates = straight();
  assert.ok(
    gates[10] < gates[19] &&
      gates[19] < gates[20] &&
      gates[20] < gates[30] &&
      gates[30] < gates[40],
  );
  const brake = straight(6.31),
    back = straight(6.31, true);
  assert.equal(brake.time20, back.time20);
  assert.equal(brake.approach, back.approach);
  assert.ok(Math.abs(brake.approach - 6.31) < 0.48);
  assert.ok(
    brake.brakingDistance > 0 && brake.overshoot >= brake.brakingDistance,
  );
  assert.ok(brake.near <= brake.stopTime && back.stopTime > 0);
});

test("sprint screen flags athletes on either side of the reference", () => {
  const data = ["M", "W"].map((Sex) => ({
    Sex,
    "10m": 2,
    "20m": 3,
    "30m": 4,
    "40m": 5,
  }));
  const all = splits(data).filter(
    (r) => r.sex === "all" && r.metric === "segment_mps",
  );
  assert.equal(all[0].median, 5);
  assert.equal(all[1].median, 10);
  assert.ok(all[0].delta > 0 && all[1].delta < 0);
  assert.ok(all.every((r) => !r.inside));
});

test("a change of run direction cannot affect the approach", () => {
  const left = freshCut({ angle: 90, pace: 4 });
  const right = freshCut({ angle: -90, pace: 4 });
  assert.deepEqual(left.slice(0, 16), right.slice(0, 16));
  assert.ok(Math.abs(turn(left).entry - 4) < 0.5);
  assert.ok(turn(left).angle > 0 && turn(right).angle < 0);
  const stop = Array.from({ length: 31 }, (_, i) => [
    Math.abs(i - 15) * 0.3,
    0,
  ]);
  assert.equal(turn(stop).resolved, null);
});

test("repeat drills preserve upstream stamina between efforts", () => {
  const a = repeats(1, 90),
    b = repeats(10, 90);
  assert.equal(a[0].exitDisplacement, b[0].exitDisplacement);
  assert.equal(a[1].startStamina, a[0].afterRest);
  assert.ok(a.at(-1).exitDisplacement < b.at(-1).exitDisplacement);
  const full = shuttle(),
    short = shuttle(1);
  assert.equal(full.length, 6);
  assert.ok(full.every((s) => s.startSpeed === 0 && s.overshoot > 0));
  assert.equal(full[0].time, short[0].time);
  assert.ok(short.at(-1).time > short[0].time);
});

test("turn grader preserves the side of a cut and flags a stop", () => {
  const left = Array.from({ length: 56 }, (_, i) => [
    Math.min(i, 15) * 0.3,
    Math.max(i - 15, 0) * 0.3,
  ]);
  const right = left.map(([x, y]) => [x, -y]);
  const result = compareTurn(left, right);
  assert.equal(result.turnRecorded, 90);
  assert.equal(result.turnRun, -90);
  assert.equal(result.comparable, false);
  assert.ok(Math.abs(result.entryRun - 3) < 1e-8);
  assert.equal(turn(left.map(() => [0, 0])).duration, null);
});

test("arrival taper improves the run but leaves errors above the screen", () => {
  const result = run(start, aroundO11, arrival);
  const grade = score(reference, result);
  const before = score(reference, run(start, aroundO11));
  assert.ok(grade.consistent && grade.flagged);
  for (const id of [1, 2])
    assert.ok(
      grade.rows.find((p) => p.id === id).p95 <
        before.rows.find((p) => p.id === id).p95,
    );
  assert.ok(Math.abs(grade.predicted - grade.observed) > 0.5);
  assert.equal(result.releaseTime, original.releaseTime);
});

test("lead-in carries actual movement across the scoring boundary", () => {
  const early = passage({ ...play, start: prefix.start, end: prefix.start })[0];
  early.t = (prefix.start - play.start) / 10;
  const result = run(early, withLeadIn(play, prefix), arrival);
  assert.equal(result.frames[0].t, 0);
  assert.ok(result.frames[0].players.find((p) => p.id === 4).speed > 0);
  assert.ok(score(reference, result).rows.some((p) => p.first === 0));
  assert.equal(result.releaseTime, original.releaseTime);
});

test("O9's sprint carries through the start without adding a waypoint", () => {
  const pause = passage({ ...play, start: pauseFrame, end: pauseFrame })[0];
  const baseline = run(start, aroundO11, standing);
  for (const isolated of [true, false]) {
    const input = isolated ? aroundO11 : play;
    const { initial, scenario } = sprintStart(input, start, pause, isolated);
    assert.equal(initial.t, -0.5);
    assert.deepEqual(
      scenario.moves.filter((m) => m[0] < 0),
      [[-0.5, 9, 55, 20, "sprint"]],
    );
    assert.equal(scenario.moves.length, input.moves.length);
    const result = run(initial, scenario, standing);
    const player = result.frames[0].players.find((p) => p.id === 9);
    assert.ok(player.speed > 0 && player.stamina < 100);
    const grade = score(reference, result);
    assert.ok(grade.rows.find((p) => p.id === 9).p95 < 3);
    assert.ok(grade.flagged);
    assert.equal(grade.consistent, isolated);
    if (isolated) {
      assert.deepEqual(result.event, baseline.event);
      assert.equal(grade.predicted, score(reference, baseline).predicted);
      for (const id of [1, 2]) {
        const path = (r) =>
          r.frames
            .map((f) => f.players.find((p) => p.id === id))
            .map(({ x, y }) => [x, y]);
        assert.deepEqual(path(result), path(baseline));
      }
    } else {
      assert.deepEqual(initial.players, pause.players);
      assert.equal(result.event.kind, "Review contact");
      assert.deepEqual(result.event.ids, [5, 11]);
      assert.ok(Math.max(...grade.rows.map((r) => r.p95)) > 7);
    }
  }
});

test("a lane order cannot grant an active bid", () => {
  const disc = { x: 0, y: 0, height: 1 };
  const thrower = { id: 7, team: 0 };
  const d = { id: 1, team: 1, x: 0.56, y: 0, available: true, reach: 2 };
  assert.equal(standingReach([d], disc, thrower, 0.2), undefined);
  d.x = 0.55;
  assert.equal(standingReach([d], disc, thrower, 0.2).kind, "Defensive reach");
  assert.equal(
    standingReach([d], { ...disc, height: 0.19 }, thrower, 0.2),
    undefined,
  );
  assert.equal(
    standingReach([d], { ...disc, height: 0, ground: true }, thrower, 0.2).kind,
    "Ground",
  );
  const late = cover(aroundO11, 0.8);
  const full = run(start, late, arrival),
    passive = run(start, late, standing);
  assert.equal(full.event.kind, "Review contact");
  assert.deepEqual(full.event, passive.event);
  assert.equal(full.diagnosticReach.kind, "Defensive reach");
  assert.equal(passive.diagnosticReach.kind, "Contested");
  assert.deepEqual(passive.diagnosticReach.ids, [1, 2]);
});

test("recorded transfer and the failed baseline remain visible", () => {
  assert.equal(reference.length, 19);
  assert.equal(start.holder, 7);
  assert.equal(reference.at(-1).holder, 2);
  assert.equal(play.moves.length, 14);
  assert.equal(original.event.kind, "Review contact");
  assert.deepEqual(original.event.ids, [3, 10]);
  assert.equal(original.diagnosticReach.kind, "Ground");
  assert.equal(run(start, play, assistedChase).event.kind, "Ground");
  const result = score(reference, original);
  assert.ok(result.flagged && !result.consistent);
  assert.ok(Math.abs(result.observed - 2.75) < 0.01);
  assert.equal(result.rows.length, 14);
  for (const f of original.frames) {
    assert.equal(f.players.length, 14);
    for (const p of f.players)
      assert.ok([p.x, p.y, p.speed, p.stamina].every(Number.isFinite));
  }
  assert.deepEqual(run(start, play), original);
});

test("a late cover order cannot alter earlier frames", () => {
  const fork = run(start, cover(play, 1));
  assert.deepEqual(fork.frames.slice(0, 11), original.frames.slice(0, 11));
  assert.equal(fork.event.kind, "Defensive reach");
  assert.deepEqual(fork.event.ids, [1]);
  assert.equal(
    fork.frames[11].players[0].x === original.frames[11].players[0].x,
    false,
  );
});

test("post hoc jog matches only the transfer proxy", () => {
  const jog = structuredClone(play);
  jog.moves.find((m) => m[1] === 2)[4] = "jog";
  const result = score(reference, run(start, jog));
  assert.ok(result.consistent && result.flagged);
  assert.equal(run(start, cover(jog, 0.5)).event.kind, "Defensive reach");
});

test("the motor sees active instructions only", () => {
  let steps = 0;
  const lineup = (initial) => {
    const team = components.lineup(initial);
    return {
      ...team,
      advance(orders, dt) {
        assert.equal(orders.length, 14);
        assert.equal(
          orders.find((m) => m.id === 3).targetX,
          steps < 120 ? 55 : 53,
        );
        for (const m of orders)
          assert.ok(
            Object.keys(m).every((k) =>
              ["id", "targetX", "targetZ", "mode"].includes(k),
            ),
          );
        steps++;
        team.advance(orders, dt);
      },
    };
  };
  assert.deepEqual(run(start, play, { ...components, lineup }), original);
  assert.ok(steps > 120);
});

test("changing first reach leaves flight untouched until the event", () => {
  const other = run(start, play, {
    ...components,
    firstReach: () => undefined,
  });
  assert.deepEqual(other.event, original.event);
  assert.equal(other.diagnosticReach, undefined);
  const alone = run(start, play, { ...assistedChase, firstReach: () => undefined });
  assert.equal(alone.event.kind, "Unresolved");
  assert.deepEqual(other.frames.slice(0, 29), original.frames.slice(0, 29));
  assert.throws(() => run(start, { ...play, pass: { ...play.pass, id: 1 } }));
  const players = components.lineup(start).read();
  const p = players[0];
  assert.equal(components.firstReach([p], p, p, 1), undefined);
  assert.equal(
    components.firstReach([p, { ...p, id: 2 }], p, players[6], 1).kind,
    "Contested",
  );
});
