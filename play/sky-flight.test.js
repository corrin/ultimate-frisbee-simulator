import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { autoType, csvParse } from "d3";

import { highArc, lastSight } from "./sky-flight.js";

test("O12's free flight brackets the last clear sighting at both rates", async () => {
  const saved = csvParse(readFileSync(new URL("../reports/sky-flight.csv", import.meta.url), "utf8"), autoType);
  const arcs = await Promise.all([120, 240].map(highArc));
  for (const arc of arcs) {
    const hz = arc[0].hz;
    const r = saved.filter((p) => p.hz === hz);
    assert.equal(arc.length, Math.ceil(lastSight * hz) + 1);
    assert.equal(arc.length, r.length);
    assert.ok(arc.at(-2).t < lastSight && arc.at(-1).t >= lastSight);
    for (const [i, step] of arc.entries()) {
      assert.equal(step.tick, i);
      assert.ok(Math.abs(step.t - i / hz) < 1e-12);
      assert.ok(Math.abs(Math.hypot(step.nx, step.ny, step.nh) - 1) < 1e-6);
      assert.ok(step.height - step.bottom >= step.half);
      for (const key of Object.keys(step)) {
        assert.ok(Math.abs(r[i][key] - step[key]) < 1e-8, hz + " Hz " + i + " " + key);
      }
    }
    const [a, b] = arc.slice(-2);
    const z = a.bottom + (b.bottom - a.bottom) * ((lastSight - a.t) * hz);
    assert.ok(Math.abs(z - 2.436) < 0.0001);
  }
  const [a, b] = arcs;
  for (let i = 0; i * 2 < b.length; i++) {
    const p = a[i], q = b[2 * i];
    assert.ok(Math.hypot(p.x - q.x, p.y - q.y, p.height - q.height) < 0.001);
  }
});

test("A display refresh rate cannot become the flight clock", async () => {
  await assert.rejects(highArc(60), /clock/);
});
