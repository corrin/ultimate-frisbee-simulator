import assert from "node:assert/strict";
import { test } from "node:test";
import cover from "../examples/coverage.json" with { type: "json" };
import { referenceReceiver } from "./rehearse.js";
import { highPass } from "./sky.js";

// UFA clip 2, O12 to O9. The motor consumes the jump request one tick
// before its first committed gather step. Include the takeoff step.
for (const hz of [120, 240]) {
  test("O9 carries his speed through the high pass gather at " + hz + " Hz", async () => {
    const order = cover[0].orders.find((p) => p.id === 9);
    const plan = highPass(cover[0], "track", { jumpAt: 1.1, order });
    const trial = await referenceReceiver(plan, { hz, inspectJump: true });
    const jump = trial.jumps.map(([p]) => p);
    const start = jump.findIndex((p) => p.state === "jump");
    const end = jump.findIndex((p) => p.airborne);
    assert.equal(start, Math.round(1.1 * hz) + 1);
    assert.ok(end > start + 1);
    const at = (tick) => trial.history[tick].players[0];
    for (let i = start + 1; i <= end; i++) {
      assert.equal(jump[i].id, 9);
      const dx = at(i).x - at(i - 1).x;
      const dy = at(i).y - at(i - 1).y;
      assert.ok(Math.hypot(dx - jump[i].vx / hz, dy - jump[i].vy / hz) < 1e-9,
        "O9's velocity and movement disagree at " + jump[i].t + " s");
    }
    const distance = Math.hypot(at(end).x - at(start).x, at(end).y - at(start).y);
    assert.ok(distance > 0.70 && distance < 0.75);
    assert.equal(trial.decisions.length, 0);
    assert.equal(trial.shift, undefined);
    assert.equal(trial.contact, undefined);
  });
}
