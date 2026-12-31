import { test } from "node:test";
import assert from "node:assert/strict";
import { DISC } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { standWithDisc, edgeInDisc } from "./check-grip.js";
import { gripConflict } from "./grip.js";
import { capturePass, contest } from "./contest.js";
import { markTrial } from "./hands.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };

test("both stock grips on all fourteen rigs put a hand edge through the disc", () => {
  for (let id = 1; id <= 14; id++) {
    for (const handed of [-1, 1]) {
      const { rig, plate } = standWithDisc(id, handed);
      const issue = plate.userData.conflict;
      assert.equal(issue.kind, "Hand through disc");
      assert.equal(issue.hand, handed === -1 ? "hand_R" : "hand_L");
      const { index } = rig.skinnedMesh.geometry;
      const face = [0, 1, 2].map((k) => index.getX(3 * issue.face + k));
      const [a, b] = edgeInDisc(rig, plate);
      for (const vertex of issue.edge) assert.ok(face.includes(vertex));
      for (const p of [a, b]) assert.ok(Math.hypot(p.x, p.y) < DISC.radius / 2);
      assert.ok(a.z < -DISC.halfHeight && b.z > DISC.halfHeight);
      assert.ok(Math.abs(a.z - issue.low) < 1e-6);
      assert.ok(Math.abs(b.z - issue.high) < 1e-6);
      if (id === 10 && handed === -1) {
        assert.equal(issue.face, 15331);
        assert.deepEqual(issue.edge, [9741, 9733]);
      }
      plate.translateZ(1);
      plate.updateMatrix();
      assert.equal(gripConflict(rig.skinnedMesh, plate), undefined);
    }
  }
});

test("O7 cannot launch through the hand or trigger a catch draw", () => {
  const start = passage(play)[0];
  for (const side of [-1, 1]) {
    const { engine } = markTrial({ side });
    const trace = capturePass(start, play, engine);
    assert.equal(trace.attempt.blocked, "Hand through disc");
    assert.equal(trace.attempt.handoff, undefined);
    assert.deepEqual(trace.samples, []);
    const verdict = contest(trace, 394065380);
    assert.equal(verdict.outcome, "Failed release");
    assert.deepEqual(verdict.rolls, []);
    assert.throws(() => engine.release({ id: 7 }, play.pass), /Hand through disc/);
  }
});
