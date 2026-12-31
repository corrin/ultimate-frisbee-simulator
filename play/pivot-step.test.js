import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { Animator } from "../upstream/disc/src/entities/Animator.ts";
import carry from "../examples/unsupported-pivot.json" with { type: "json" };
import { cutOrder } from "./cut-orders.js";
import { athleteSurface } from "./disc-eyes.js";
import { lineup } from "./disc.js";
import { laneRig } from "./lane-rig.js";
import { openingLineup } from "./motion.js";
import { passage } from "./recording.js";
import { checkView, leavingStance } from "./pivot-step.js";
import { observeThrows } from "./possession-pass.js";
import opening from "../examples/o6-pivot.json" with { type: "json" };

// One handler, no opponent, swing or disc flight. Keep the motor's
// incoming 120 Hz preparation identical when changing the in-play clock.
function isolate() {
  const { holder, source } = opening;
  const frame = passage({ source, start: 0, end: 0, velocities: true })[0];
  const players = frame.players.filter((p) => p.id === holder);
  return { ...openingLineup({ players }, "stride").start, holder };
}
function order(i, hz, choice = "early") {
  const [faceX, faceZ] = opening.face;
  const [first, second] = opening.orders[choice];
  const [, targetX, targetZ, desiredSpeed] =
    second && i >= (second[0] * hz) / 10 ? second : first;
  return [
    {
      id: opening.holder,
      mode: targetX == null ? "idle" : "pivot",
      faceX,
      faceZ,
      targetX,
      targetZ,
      desiredSpeed,
    },
  ];
}
test("an interrupted reversal puts O6's ankle back on the old plant even at 960 Hz", () => {
  for (const hz of [120, 240, 480, 960]) {
    const start = isolate();
    const anim = new Animator({ detail: 0.65 });
    let actor;
    start.preparation.onStride = (p) => {
      actor = anim.add(laneRig(p), p, { id: p.id, handed: -1 });
      return (dt) => anim.update(dt);
    };
    const team = lineup(start, true);
    const dt = 1 / hz;
    actor.carrying = true;
    anim.update(0);
    const ankle = () => actor.rig.bones.foot_R.getWorldPosition(new Vector3());
    let issue;
    for (let i = 0; i < hz; i++) {
      const before = ankle();
      team.advance(order(i, hz), dt);
      const check = leavingStance(actor);
      anim.update(dt);
      issue = check?.();
      if (!issue) continue;
      assert.equal(issue.id, 6);
      assert.equal(issue.side, "R");
      assert.ok(Math.abs((i + 1) * dt - 0.8) < 0.006);
      assert.ok(issue.gap > 0.58);
      assert.ok(before.distanceTo(ankle()) > 0.58);
      assert.throws(() => checkView(issue), /foot contact review/);
      break;
    }
    assert.ok(issue);
  }
});

test("the interrupted foot prevents a later release, including after replanting", () => {
  for (const choice of ["square", "early"]) {
    const start = isolate();
    const trace = observeThrows();
    const stop = choice === "early" ? 87 : 2;
    start.preparation.onStride = trace.prepareHandler;
    const team = lineup(start, true, trace.observe);
    for (let i = 0; i <= 168; i++) {
      team.present(i / 120, team.read());
      if (i < 96) {
        assert.equal(trace.releaseSupport(6), i < stop ? "Hand through disc" : "Review carry transition");
        assert.equal(trace.interrupted.size, 0);
      }
      team.advance(order(i, 120, choice), 1 / 120);
    }
    assert.equal(
      trace.releaseSupport(6),
      choice === "early" ? "Review interrupted step" : "Review carry transition",
    );
    assert.equal(trace.transitions[0].t, stop / 120);
    assert.ok(trace.transitions[0].gap > 0.2);
    assert.equal(trace.releaseSupport(5), undefined);
  }
});

test("O12 cannot release from a pivot locked between running steps", () => {
  for (const [hz, first, drag] of [[120, 43, 45], [240, 84, 89]]) {
    const { id, team, start: [x, y, vx, vy], cuts, hz: rate } = carry.order;
    const { start } = openingLineup({ players: [{ id, team, x, y, vx, vy }] }, "stride3");
    start.holder = id;
    const animator = new Animator({ detail: 0.65 });
    let actor, surface;
    start.preparation.onStride = (p) => {
      const rig = laneRig(p);
      actor = animator.add(rig, p, { id });
      actor.carrying = true;
      surface = athleteSurface(rig.skinnedMesh);
      return (dt) => animator.update(dt);
    };
    const lane = lineup(start, true);
    let pivot;
    for (let tick = 1; tick <= drag; tick++) {
      const target = cuts[Math.floor((tick - 1) * rate / hz)];
      lane.advance([cutOrder(actor.loco, target)], 1 / hz);
      animator.update(1 / hz);
      pivot ??= lane.pivot(id);
      if (tick < first) {
        assert.equal(pivot, null);
        continue;
      }
      assert.ok(pivot);
      if (tick < drag) {
        assert.ok(actor.loco.foot.contact);
        assert.ok(!actor.feet.L.contact && !actor.feet.R.contact);
        actor.rig.root.updateMatrixWorld(true);
        const { geometry } = surface(tick);
        geometry.computeBoundingBox();
        assert.ok(geometry.boundingBox.min.y > actor.loco.groundY + 0.12);
        assert.equal(lane.releaseBlock(id, pivot), "Review airborne pivot");
      } else {
        assert.notDeepEqual(lane.pivot(id), pivot);
        assert.equal(lane.releaseBlock(id, pivot), "Travel");
      }
    }
  }
});
