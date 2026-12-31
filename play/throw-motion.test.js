import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { throwMotion } from "./throw-motion.js";
import { heldPlane } from "./hands.js";
import { lineup, standing } from "./disc.js";
import { observeThrows } from "./possession-pass.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };

const actor = passage(play)[0].players.find((p) => p.id === 7);

test("O7's grip stays seated through a live windup and fake", () => {
  const team = heldPlane.lineup({ players: [actor], holder: 7 });
  let prior;
  for (let i = 0; i < 180; i++) {
    if (i === 60) team.gesture("windup");
    if (i === 120) team.gesture("fake");
    team.advance([{ id: 7, mode: "idle" }], standing.dt);
    const disc = team.heldDisc();
    const normal = new Vector3().fromArray(disc.normal);
    if (prior) assert.ok(normal.dot(prior) > 0);
    prior = normal;
  }
});

test("consecutive pivot tags seat the disc on the current thrower", () => {
  const start = passage(play)[0];
  const trace = observeThrows(() => {});
  const team = lineup(start, true, trace.observe);
  team.present(0);
  team.replayPivot(2);
  team.present(standing.dt);
  for (const [i, id] of [7, 2].entries()) {
    const player = start.players.find((p) => p.id === id);
    const { pos } = trace.held[i];
    assert.ok(Math.hypot(pos.x - player.x, pos.z - player.y) < 1);
  }
});

for (const type of ["forehand", "backhand"])
  for (const side of [-1, 1])
    test(`O7 keeps the same face of the ${type} disc in hand, side ${side}`, () => {
      const peaks = [];
      for (const hz of [120, 240, 480]) {
        const { mount, anchor } = throwMotion(
          actor,
          { ...play.pass, type },
          { side, dt: 1 / hz },
        );
        const { history, release } = mount;
        assert.equal(history.length, 0.175 * hz + 1);
        assert.equal(history.at(-1).tick, 0.075 * hz);
        assert.ok(history.every((s) => s.blocked === "Hand through disc"));
        assert.equal(release.blocked, "Hand through disc");
        assert.ok(history[0].pos.distanceTo(anchor.history[0].pos) < 1e-8);
        assert.ok(history[0].normal.angleTo(anchor.history[0].normal) < 1e-7);
        const delta = history.map((s, i) =>
          s.pos.distanceTo(anchor.history[i].pos),
        );
        assert.ok(Math.max(...delta) < 0.02801);
        assert.ok(history.slice(1).every((s) => s.jump < 90));
        const peak = history.slice(1).reduce((p, s) => Math.max(p, s.jump), 0);
        peaks.push(peak);
        if (side === -1) {
          assert.ok(anchor.history.some((s) => s.jump > 160));
          assert.ok(Math.max(...delta) > 0.02799);
          assert.ok(release.velocityChange > 9);
        }
      }
      assert.ok(peaks[2] < peaks[1] && peaks[1] < peaks[0]);
    });
test("a partial swing cannot be graded as a completed release", () => {
  assert.throws(() => throwMotion(actor, play.pass, { dt: 1 / 60 }), /clock/);
  assert.throws(() => throwMotion(actor, { ...play.pass, at: 0.1 }), /pivot/);
  assert.throws(() => throwMotion(actor, { ...play.pass, id: 4 }), /thrower/);
});
