import { capturePass, contest, catchSeeds } from "./contest.js";
import assert from "node:assert/strict";
import { markProbe, sweep } from "./hands.js";
import { passage } from "./recording.js";
import { settled } from "./disc.js";
import { cutterSight } from "./sight.js";
import { scaleLinear, csvFormat } from "d3";
import { writeFileSync } from "node:fs";
import { Vector3 } from "three";
import play from "../examples/lane.json" with { type: "json" };
const [start, ...rest] = passage(play);
const end = rest.at(-1).players.find((p) => p.id === 2);
const rows = [];
for (const dt of [settled.dt, settled.dt / 2]) {
  for (const [side, at, screen, requested] of [
    [-1, 1.1, false],
    [-1, 1.15, false],
    [1, 1.15, false],
    [-1, 1.15, true],
    [-1, 1.15, false, new Vector3(60, 1, 26)],
  ]) {
    const initial = structuredClone(start);
    const body = (id) => initial.players.find((p) => p.id === id);
    body(7).facing = -Math.PI / 2;
    Object.assign(body(8), { x: 52.4, y: 26.09, facing: Math.PI / 2 });
    if (screen) Object.assign(body(3), { x: 49.5, y: 25 });
    const plan = {
      ...play,
      moves: play.moves.filter((m) => m[1] !== 8 && (!screen || m[1] !== 3)),
      pass: { ...play.pass, power: 0.5, aim: [end.x, end.y] },
    };
    const { engine, hands } = markProbe({ side, at, dt, requested });
    const trace = capturePass(initial, plan, engine);
    const row = {
      dt,
      side,
      at,
      screen,
      pivotX: trace.attempt.pivot.x,
      pivotY: trace.attempt.pivot.z,
      blocked: trace.attempt.blocked,
      gripReview: trace.attempt.handoff?.gripReview,
    };
    rows.push(row);
    if (trace.attempt.blocked) continue;
    const { disc, bodies } = trace.samples[0];
    const visual = cutterSight(
      bodies.map((p) => ({
        id: p.id,
        x: p.pos.x,
        y: p.pos.z,
        radius: p.radius,
        stature: p.attr.height,
      })),
      disc,
    );
    const first = contest(trace, catchSeeds(1)[0]);
    const hit = sweep(
      { ...trace, samples: trace.samples.filter((s) => s.t <= first.t) },
      hands,
      dt,
    );
    if (at === 1.1 || side === 1) {
      assert.deepEqual(trace.obstruction.ids, [8]);
      assert.equal(Boolean(trace.obstruction.wrist), at === 1.1);
      assert.equal(hit.touch != null, at === 1.1);
      assert.deepEqual(first.rolls, []);
      assert.equal(first.outcome, "unresolved");
      assert.equal(first.holder, undefined);
      assert.equal(first.t, trace.samples.at(-1).t);
    }
    Object.assign(row, {
      x: disc.x,
      y: disc.y,
      height: disc.height,
      visible: visual.disc,
      ...hit,
      obstruction: trace.obstruction?.t,
      outcome:
        hit.touch != null
          ? "Review hand contact"
          : (first.reason ?? first.outcome),
      holder: hit.touch == null ? first.holder : undefined,
    });
    if (!trace.obstruction) {
      const i = trace.samples.findIndex((f) => f.disc.x <= end.x);
      if (i < 1) throw Error("Missed plane");
      const a = trace.samples[i - 1],
        b = trace.samples[i];
      const plane = (lo, hi) =>
        scaleLinear([a.disc.x, b.disc.x], [lo, hi])(end.x);
      row.freeTime = plane(a.t, b.t);
      row.freeHeight = plane(a.disc.height, b.disc.height);
    }
  }
}
writeFileSync("reports/hands.csv", csvFormat(rows) + "\n");
