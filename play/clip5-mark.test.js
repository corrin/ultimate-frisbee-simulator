import { test } from "node:test";
import assert from "node:assert/strict";
import { passage } from "./recording.js";
import { positionFrame } from "./approach-vector.js";
import { openingLineup } from "./motion.js";
import { lineup, coast, standing } from "./disc.js";
import { reviewContact } from "./run.js";
import mark from "../examples/clip5-mark.json" with { type: "json" };

const { source, frame, players, opening } = mark;
const recording = passage({ source, start: frame - 2, end: frame });
const all = positionFrame(recording, 2).players;

test("D8 and O14 start on their last three UFATrack samples", () => {
  for (const p of players) {
    const actual = all.find((q) => q.id === p.id);
    for (const key of Object.keys(p))
      assert.ok(Math.abs(actual[key] - p[key]) < 1e-10);
  }
});

for (const runners of [players, all]) {
  test(`D8 and O14 keep their line before contact with ${runners.length} players`, () => {
    const { start } = openingLineup({ players: runners }, opening);
    const team = lineup(start, true);
    const initial = team.catchBodies();
    let before = team.read(), orders;
    for (let tick = 1; tick <= 12; tick++) {
      if (tick === 1 || tick === 7) orders = team.catchBodies().map(coast);
      team.advance(orders, standing.dt);
      const t = tick * standing.dt;
      assert.deepEqual(team.takeHits(), []);
      const after = team.read();
      assert.equal(reviewContact(after, t, before), undefined);
      before = after;
      const bodies = team.catchBodies();
      for (const { id } of players) {
        const p = initial.find((q) => q.id === id);
        const q = bodies.find((r) => r.id === id);
        for (const k of ["x", "z"]) {
          const drift = q.pos[k] - p.pos[k] - t * p.vel[k];
          assert.ok(Math.abs(drift) < 1e-10, `#${id} drifted ${drift} m along ${k} at ${t} s`);
          assert.ok(Math.abs(p.vel[k] - q.vel[k]) < 1e-10);
        }
      }
    }
  });
}
