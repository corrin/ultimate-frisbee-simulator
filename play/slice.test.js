import test from "node:test";
import assert from "node:assert/strict";
import { passage, lineups } from "./recording.js";
import { replaySlice, scriptSlice } from "./slice.js";
import { executeSlice } from "./execute-slice.js";
import windows from "../examples/possession-windows.json" with { type: "json" };

const frames = passage({ source: "2_3", start: 0, velocities: true });

for (const { clip, end, passes } of windows) {
  test(
    "clip " +
      clip +
      " preserves all 14 players across five attempts, including the interrupted step",
    () => {
      const source = passage({
        source: "2_" + clip,
        start: 0,
        velocities: true,
      });
      const schedule = passes.map((p) => p.release[1]);
      const full = replaySlice(source, 0, end, 0, "history", schedule);
      assert.equal(full.states.length, 14 * (end + 1));
      assert.equal(full.shifts, 0);
      assert.deepEqual(
        full.attempts,
        passes.map((p, i) => ({
          frame: schedule[i],
          thrower: i === 0 ? source[0].holder : passes[i - 1].receiver,
          blocked:
            p.tag === (clip === 5 ? 137 : 150)
              ? "Review interrupted step"
              : i === 0 ? "Hand through disc" : "Review carry transition",
        })),
      );
      const start = passes[1].tag - 1,
        last = passes[4].tag;
      const part = replaySlice(source, start, last, 0, "history", schedule);
      assert.deepEqual(
        part.states,
        full.states.slice(14 * start, 14 * (last + 1)),
      );
      assert.deepEqual(part.contact, full.contact);
      assert.throws(
        () =>
          replaySlice(source, 0, end, 0, "history", [
            schedule[0],
            schedule[0] + 1,
          ]),
        /successive/,
      );
      if (clip === 5) {
        assert.deepEqual(full.contact.ids, [8, 14]);
        assert.equal(full.contact.t, 297 / 120);
        const first = full.states.find((p) => p.id === 10 && p.frame === 37);
        assert.ok(first.positionError > 4.49 && first.positionError < 4.50);
        const firstOnly = replaySlice(source, 0, 37, 0, "history", [schedule[0]]);
        assert.deepEqual(firstOnly.states, full.states.slice(0, 38 * 14));
      }
    },
  );
}

test("the blocked O6 throw removes the isolated return collision but leaves D8 against O14", () => {
  const players = passage({ source: "2_5", start: 0, velocities: true });
  const pair = (p) => p.id === 6 || p.id === 10;
  for (const release of [62, 63, 64, 65]) {
    const plan = scriptSlice(players, 0, 71, "history", [14, release]);
    const first = executeSlice(plan).contact;
    assert.deepEqual(first.ids, [8, 14]);
    assert.equal(first.t, 297 / 120);
    plan.start.players = plan.start.players.filter(pair);
    for (const row of plan.events) if (row.orders) row.orders = row.orders.filter(pair);
    const { attempts, contact: event } = executeSlice(plan);
    assert.equal(event, undefined);
    assert.equal(attempts[0].blocked, "Hand through disc");
    assert.equal(attempts[1].blocked, "Review carry transition");
  }
});

test("a failed release holds O6 until the next external possession tag", () => {
  const clip = passage({ source: "2_5", start: 0, velocities: true });
  const run = (release) => replaySlice(clip, 10, 38, 0, "history", release);
  const control = run();
  const o6 = (r) => r.states.find((p) => p.frame === 37 && p.id === 6);
  assert.equal(o6(control).simVx, 0);
  for (let f = 11; f <= 18; f++) {
    assert.throws(() => run(f), /Hand through disc/);
    const candidate = run([f]);
    assert.deepEqual(candidate.attempts, [{ frame: f, thrower: 6, blocked: "Hand through disc" }]);
    assert.deepEqual(candidate.states, control.states);
    assert.equal(candidate.shifts, 0);
    assert.deepEqual(candidate.contact, control.contact);
    assert.deepEqual(candidate.contact.ids, [8, 14]);
    assert.equal(candidate.contact.t, 297 / 120);
    assert.equal(
      candidate.team.releaseBlock(6, candidate.team.pivot(6)),
      "Unavailable thrower",
    );
    assert.notEqual(
      candidate.team.releaseBlock(10, candidate.team.pivot(10)),
      "Unavailable thrower",
    );
  }
  for (const invalid of [0, 1.5, 37, 38])
    assert.throws(() => run(invalid), /initial possession/);
});

test("selecting a later slice preserves every player's motion through a pivot change", () => {
  const full = replaySlice(frames, 240, 250, 192, "split").states;
  const part = replaySlice(frames, 247, 249, 192, "split").states;
  assert.deepEqual(part, full.slice(7 * 14, 10 * 14));
  assert.equal(part.length, 42);
  const o6 = part.find((r) => r.id === 6);
  assert.deepEqual([o6.vx, o6.vy], [-4.35, 4.13]);
  assert.ok(o6.simVx < -3 && o6.simVy > 1.6);
  assert.ok(o6.velocityError > 2.697 && o6.velocityError < 2.698);
});

test("clip-edge tracking estimates remain distinct from the motor's cold start", () => {
  const first = replaySlice(frames, 0, 0).states;
  assert.equal(first.length, 14);
  assert.deepEqual([first[0].vx, first[0].vy], [-0.26, 0.34]);
  assert.equal(first[0].simVx, 0);
  assert.equal(first[0].simVy, 0);
  assert.equal(first[0].motionError, null);
  assert.equal(first[0].positionVx, null);
  assert.throws(() => replaySlice(frames, 1, 0), /bounds/);
  assert.throws(() => replaySlice(frames, 0, frames.length), /bounds/);
});

test("half-second orders correct O6's approach before the next holder tag", () => {
  const trace = replaySlice(frames, 246, 248, 192).states;
  const handover = replaySlice(frames, 247, 247, 192).states;
  assert.deepEqual(trace.slice(14, 28), handover);
  const o6 = handover.find((r) => r.id === 6);
  assert.ok(Math.abs(o6.positionVx + 4.2) < 1e-9);
  assert.ok(Math.abs(o6.positionVy - 4.85) < 1e-9);
  assert.ok(o6.velocityError < 1 && o6.positionError < 0.6);
  assert.ok(o6.motionError > 1.6);
});

test("the following position checks motion without steering the incoming player", () => {
  const changed = structuredClone(frames);
  changed[248].players.find((p) => p.id === 6).x += 1;
  const atChange = (f) =>
    replaySlice(f, 247, 247, 192).states.find((p) => p.id === 6);
  const a = atChange(frames),
    b = atChange(changed);
  assert.notEqual(a.motionError, b.motionError);
  assert.deepEqual(
    [a.simVx, a.simVy, a.simX, a.simY],
    [b.simVx, b.simVy, b.simX, b.simY],
  );
});

test("missing velocity on a single defender blocks the slice", () => {
  const rows = frames[0].players.map((p) => ({
    ...p,
    frame: 0,
    class: p.team ? "defense" : "offense",
  }));
  rows.find((p) => p.team).vy = null;
  assert.throws(() => lineups(rows, 0, 0, true), /velocity/);
  assert.throws(
    () => replaySlice(lineups(rows, 0, 0), 0, 0),
    /Missing slice state/,
  );
});

test("reference velocity never controls the motor", () => {
  const changed = structuredClone(frames);
  changed[43].players[0].vx += 10;
  const original = replaySlice(frames, 43, 45).states;
  const probe = replaySlice(changed, 43, 45).states;
  assert.notEqual(original[0].velocityError, probe[0].velocityError);
  assert.deepEqual(original.slice(14), probe.slice(14));
});

test("moving openings preserve motor history across a cut and a blocked throw", () => {
  const source = passage({ source: "2_5", start: 0, velocities: true });
  const run = (start, end) =>
    replaySlice(source, start, end, 0, "history", [14], undefined, "approach");
  const full = run(0, 37);
  const runner = full.states.find((s) => s.id === 10);
  assert.ok(runner.velocityError < 0.001 && runner.positionError < 0.001);
  assert.deepEqual(run(21, 37).states, full.states.slice(21 * 14));
  assert.deepEqual(run(0, 0).states, full.states.slice(0, 14));
  assert.deepEqual(full.contact.ids, [8, 14]);
  assert.ok(Math.abs(full.contact.t - 239 / 120) < 1e-12);
  assert.equal(full.attempts[0].blocked, "Hand through disc");
  const missing = structuredClone(source[0]);
  delete missing.players[0].vx;
  assert.throws(
    () =>
      replaySlice(
        [missing],
        0,
        0,
        0,
        "history",
        undefined,
        undefined,
        "approach",
      ),
    /Missing opening velocity/,
  );
});

test("a cropped recording retains contact before the first camera frame", () => {
  const source = passage({ source: "2_2", start: 0, velocities: true });
  const result = replaySlice(
    source,
    5,
    6,
    0,
    "history",
    undefined,
    undefined,
    "approach",
  );
  assert.equal(result.contact.t, -0.5);
  assert.deepEqual(result.contact.ids, [5, 10]);
});

test("serialized mock orders replay without tracking data, future orders or a tag catch", () => {
  const source = passage({ source: "2_5", start: 0, velocities: true });
  const script = scriptSlice(source, 0, 37, "sprint", [14], "approach");
  const plan = JSON.parse(JSON.stringify(script));
  assert.ok(plan.events.length < 12);
  assert.ok(
    plan.start.players.every(
      (p) => Object.keys(p).sort().join(",") === "id,team,x,y",
    ),
  );
  assert.equal(JSON.stringify(plan).includes('"vx"'), false);
  assert.equal(JSON.stringify(plan).includes('"receiver"'), false);
  const control = replaySlice(
    source,
    0,
    37,
    0,
    "sprint",
    [14],
    undefined,
    "approach",
  );
  source.length = 0;
  const cuts = [];
  const result = executeSlice(plan, {
    record(team) {
      cuts.push(team.catchBodies());
    },
  });
  for (const row of control.states) {
    const body = cuts[row.frame].find((b) => b.id === row.id);
    assert.deepEqual(
      [body.pos.x, body.pos.z, body.vel.x, body.vel.z],
      [row.simX, row.simY, row.simVx, row.simVy],
    );
  }
  assert.deepEqual(result.attempts, control.attempts);
  for (const event of plan.events.filter((e) => e.at >= 17)) {
    for (const o of event.orders ?? []) o.mode = "idle";
  }
  const alt = [];
  executeSlice(plan, {
    record(team) {
      alt.push(team.catchBodies());
    },
  });
  assert.deepEqual(alt.slice(0, 18), cuts.slice(0, 18));
  assert.notDeepEqual(alt[20], cuts[20]);
});
