import { aroundO11, assistedStop } from "./lane-fixtures.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { overlap, control, laneSpace } from "./control.js";
import { lineup, settled } from "./disc.js";
import { capturePass } from "./contest.js";
import { cover } from "./run.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };
const start = passage(play)[0];

test("an O2 jump commits through landing despite repeated jump and brake orders", () => {
  const plan = {
    ...play,
    moves: [
      ...play.moves,
      [1.2, 2, 46.5, 25.5, "jump"],
      [1.4, 2, 43, 20, "jump"],
      [1.55, 2, 43, 20, "idle"],
    ],
  };
  const trace = capturePass(start, plan, settled);
  const bodies = trace.samples.map((s) => s.bodies.find((p) => p.id === 2));
  const up = bodies.filter((p) => p.air.airborne);
  const first = bodies.indexOf(up[0]);
  const land = bodies.indexOf(up.at(-1)) + 1;
  assert.ok(first > 0 && land < bodies.length);
  assert.equal(land - first, up.length);
  assert.ok(up.every((p) => p.state === "jump"));
  assert.ok(up[0].vel.y > 0 && up.at(-1).vel.y < 0);
  assert.ok(Math.hypot(up[0].vel.x, up[0].vel.z) > 0);
  for (let i = 1; i < up.length; i++) {
    assert.ok(up[i].vel.y < up[i - 1].vel.y);
    assert.equal(up[i].vel.x, up[0].vel.x);
    assert.equal(up[i].vel.z, up[0].vel.z);
  }
  assert.equal(bodies[land].state, "landing");
});

test("sparse orders cannot suspend a jump or move O2 twice on one tick", () => {
  for (const arrival of [false, true]) {
    const players = [{ id: 2, team: 0, x: 45, y: 24 }];
    const team = lineup({ players }, arrival);
    const jump = { id: 2, mode: "jump" };
    const idle = { id: 2, mode: "idle" };
    const read = () => team.catchBodies()[0];
    team.advance([jump], 1 / 120);
    for (let i = 0; i < 40; i++) team.advance([idle], 1 / 120);
    const airborne = read();
    assert.equal(airborne.air.airborne, true);
    assert.throws(() => team.advance([idle, jump], 1 / 120), /Multiple/);
    assert.throws(
      () => team.advance([{ id: 9, mode: "idle" }], 1 / 120),
      /Unknown/,
    );
    assert.deepEqual(read(), airborne);
    team.advance([], 1 / 120);
    assert.ok(read().vel.y < airborne.vel.y);
    for (let i = 0; i < 239; i++) team.advance([], 1 / 120);
    const landed = read();
    assert.equal(landed.air.airborne, false);
    assert.ok(landed.pos.y < airborne.pos.y);
  }
});

test("O2 cannot reverse across the lane until landing in either running mode", () => {
  for (const hz of [120, 240]) {
    for (const arrival of [false, true]) {
      const team = lineup(
        {
          players: [{ id: 2, team: 0, x: 45, y: 24, facing: Math.PI / 2 }],
        },
        arrival,
      );
      let takeoff, landing;
      for (let tick = 0; tick < hz * 3; tick++) {
        const [p] = team.catchBodies();
        if (p.air.airborne) {
          takeoff ??= p;
          assert.equal(p.vel.x, takeoff.vel.x);
          assert.equal(p.vel.z, takeoff.vel.z);
        } else if (takeoff) landing ??= p;
        const order = {
          id: 2,
          mode: tick === hz ? "jump" : "sprint",
          targetX: tick <= hz ? 55 : 35,
          targetZ: 24,
        };
        team.advance([order], 1 / hz);
      }
      assert.ok(takeoff.vel.x > 0);
      assert.equal(landing.state, "landing");
      assert.ok(team.catchBodies()[0].vel.x < 0);
    }
  }
});

test("a recovery crossing between motor samples cannot disappear", () => {
  const p = (x, y) => ({ x, y, radius: 0.32 });
  assert.ok(overlap(p(-1, 0), p(0, 0), p(1, 0), p(0, 0)));
  assert.ok(!overlap(p(-1, 1), p(0, 0), p(1, 1), p(0, 0)));
});

test("control, a brief touch and overlapping reaches survive registration reversal", () => {
  for (const players of [start.players, start.players.toReversed()]) {
    const space = laneSpace();
    const trace = capturePass(
      { ...start, players },
      aroundO11,
      settled,
      space.sample,
    );
    assert.equal(control(trace, 0.05).holder, 2);
    assert.equal(control(trace, 0.15).kind, "brief touch");
    assert.ok(!space.flag);
    const defense = laneSpace();
    const contested = capturePass(
      { ...start, players },
      cover(play, 0.6),
      assistedStop,
      defense.sample,
    );
    assert.equal(control(contested, 0.05).kind, "unresolved");
    assert.ok(defense.flag.t < control(contested, 0.05).t);
  }
});
