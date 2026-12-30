import assert from "node:assert/strict";
import test from "node:test";
import { departures, progress } from "./check-acceleration.js";
import { passage } from "./recording.js";

test("a near-rest departure needs clean prehistory and an off-disc runner", () => {
  const frames = passage({ source: "2_4", start: 0, end: 27 });
  const screen = (flags = []) =>
    departures(frames, 4, flags, 0.2).some((r) => r.id === 4);
  assert.ok(screen());
  assert.ok(!screen([{ clip: 4, id: 4, start: 0, frame: 5 }]));
  assert.equal(departures(frames.slice(3), 4, [], 0.2).length, 0);
  frames[7].holder = 4;
  assert.ok(!screen());
});

test("clip 3 O6 is moving before the stable pivot and loses ground before the run cap", () => {
  const frames = passage({ source: "2_3", start: 0, end: 269 });
  const trace = (mode) =>
    progress(frames, { clip: 3, id: 6, start: 247, lead: 22 }, mode, "team");
  const run = trace("run"),
    sprint = trace("sprint");
  assert.equal(run.length, 23);
  assert.ok(run[0].history > 2.7);
  assert.equal(run[0].speed, 0);
  assert.ok(run[5].lag > 2.35);
  assert.equal(run[5].lag, sprint[5].lag);
  assert.ok(Math.abs(sprint.at(-1).error - 3.4873) < 0.0001);
});

test("clip 5 O10 has no prehistory at the start of the approach", () => {
  const frames = passage({ source: "2_5", start: 0, end: 19 });
  const trace = progress(
    frames,
    { clip: 5, id: 10, start: 0, lead: 19 },
    "sprint",
    "team",
  );
  assert.equal(trace[0].history, null);
  assert.ok(trace[5].observed > 3.48);
  assert.ok(Math.abs(trace.at(-1).error - 4.39954) < 0.00001);
  assert.ok(Math.abs(trace.at(-1).error - trace.at(-1).lag) < 1e-10);
});
