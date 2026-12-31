import { aroundO11 } from "./lane-fixtures.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { DiscRuntime } from "../upstream/disc/src/sim/DiscRuntime.ts";
import { aeroProbe, discNormal } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { gripRelease, heldPlane } from "./hands.js";
import { launchPass, releaseReview } from "./handoff.js";
import { capturePass, contest, possessionReview } from "./contest.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };

test("the requested bank cannot rotate the disc out of either hand", () => {
  for (const hand of ["L", "R"])
    for (const type of ["forehand", "backhand"]) {
      const pos = new Vector3(6, 1, 3),
        normal = new Vector3(-0.4, 0.7, 0.2).normalize();
      const grip = { id: 7, pos, normal };
      const request = {
        type,
        hand,
        aim: new Vector3(1, 0, 1),
        from: pos,
        angle: 0,
        bank: 0.4,
        power: 0.52,
        spin: 0.8,
      };
      const a = new DiscRuntime(),
        b = new DiscRuntime();
      b.wind.set(0.4, 0, -1.2);
      const diagnostic = launchPass(a, request, grip);
      const held = launchPass(b, request, grip, true);
      assert.ok(diagnostic.normalChange > 1);
      assert.equal(releaseReview({ t: 0, handoff: diagnostic }), "disc angle jumps at release");
      assert.equal(releaseReview({ t: 0, handoff: held }), "unverified release speed and spin");
      assert.equal(held.normalChange, 0);
      assert.ok(discNormal(b.state).distanceTo(normal) < 1e-12);
      assert.ok(b.state.pos.equals(pos));
      assert.ok(b.state.vel.equals(a.state.vel));
      assert.ok(b.state.omega.equals(a.state.omega));
      const probe = aeroProbe(b.state, b.wind);
      assert.equal(b.state.alpha, probe.alpha);
      assert.equal(b.state.airspeed, probe.airspeed);
      assert.equal(b.state.spin, b.state.omega.z);
      assert.equal(b.state.t, 0);
      assert.throws(
        () => launchPass(b, request, undefined, true),
        /Missing throwing grip/,
      );
      assert.throws(
        () => launchPass(b, request, { ...grip, pos: new Vector3() }, true),
        /Invalid throwing grip/,
      );
      assert.throws(
        () => launchPass(b, request, { ...grip, normal: new Vector3() }, true),
        /Invalid throwing grip/,
      );
    }
});

test("O7's angle jump can manufacture an apparent completion", () => {
  const start = passage(play)[0];
  const control = capturePass(start, aroundO11, gripRelease);
  const candidate = capturePass(start, aroundO11, heldPlane);
  const draw = contest(control, 394065380);
  assert.equal(draw.holder, 2);
  assert.equal(possessionReview(control, draw, 1.1), undefined);
  assert.equal(
    possessionReview(control, draw, 1.2),
    "Hand through disc",
  );
  const before = control.attempt.handoff,
    after = candidate.attempt.handoff;
  assert.ok(before.normalChange > 64 && before.normalChange < 65);
  assert.equal(before.velocityChange, after.velocityChange);
  assert.ok(after.handSpeed < 0.02 && after.velocityChange > 12);
  assert.equal(after.normalChange, 0);
  const missed = contest(candidate, draw.seed);
  assert.equal(missed.outcome, "throwaway");
  assert.deepEqual(missed.rolls, []);
  assert.equal(
    possessionReview(candidate, missed),
    "Hand through disc",
  );
  for (const [i, sample] of candidate.samples.entries())
    assert.deepEqual(sample.players, control.samples[i].players);
});
