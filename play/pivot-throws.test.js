import assert from "node:assert/strict";
import { test } from "node:test";
import { csvFormat } from "d3";
import { readFileSync } from "node:fs";
import aim from "../reports/pivot-aim.json" with { type: "json" };
import cameras from "../examples/windup-rays.json" with { type: "json" };
import { releaseState, swingRun } from "./fit-pivot.js";
import { checkSwing, exposures } from "./check-swing.js";

test("the O10 diagnostic retains hand motion and the grip disqualification at both rates", async () => {
  const { command } = aim[0];
  for (const hz of [120, 240]) {
    const { history, held, blocked } = await swingRun({ ...command, hz });
    assert.equal(blocked, undefined);
    assert.equal(held.gripReview, "Hand through disc");
    assert.equal(history.at(-1).blocked, held.gripReview);
    const exit = releaseState(command.order, held, "mounted");
    for (const [key, heldKey] of [["pos", "position"], ["vel", "velocity"],
      ["orient", "orient"], ["omega", "omega"]]) {
      assert.deepEqual(exit.state[key].toArray(), held[heldKey]);
    }
    assert.equal(exit.details.velocityChange, 0);
    assert.equal(exit.details.spinChange, 0);
    assert.equal(exit.state.spin, held.omega[2]);
    assert.ok(Math.abs(exit.state.airspeed - exit.state.vel.length()) < 1e-12);
    assert.equal(exit.state.t, 0);
    const altered = releaseState({ ...command.order, power: 1, spin: 0 }, held, "mounted");
    assert.deepEqual(altered.state, exit.state);
    const { state, details } = releaseState(command.order, held, "command");
    assert.deepEqual(state.pos, exit.state.pos);
    assert.equal(details.normalChange, 0);
    assert.ok(details.velocityChange > 6 && details.exitSpeed > 8);
    const rows = exposures({ state, history, hz, offset: command.delay / 120, camera: cameras[0] });
    const windup = rows.filter((r) => !r.fit);
    assert.deepEqual(windup.map((r) => r.video), [404, 405, 406, 407, 409, 410]);
    assert.deepEqual(windup.map((r) => r.phase), ["held", "held", "held", "held", "air", "air"]);
    assert.ok(windup.filter((r) => r.phase === "held").every((r) => r.miss > 0.10));
    assert.ok(windup[2].miss > 0.58);
    const free = exposures({ state: exit.state, history, hz,
      offset: command.delay / 120, camera: cameras[0] });
    assert.ok(free.find((r) => r.video === 410).miss > 0.48);
    assert.ok(windup.at(-1).miss < 0.10);
    assert.ok(free.some((r) => r.fit && r.phase === "ground"));
    assert.ok(rows.every((r) => r.phase !== "ground"));
    assert.ok(windup.every((r) => !r.depth));
    assert.equal(rows.filter((r) => r.fit).length, 15);
  }
});

test("each O10 windup comparison identifies one candidate and one camera exposure", async () => {
  const rows = await checkSwing();
  for (const row of rows)
    assert.equal(row.gripReview, row.source === "air" ? undefined : "Hand through disc");
  const ids = rows.map(({ hz, source, mode, index, lens, video }) =>
    [hz, source, mode, index, lens, video].join("/"));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(csvFormat(rows), readFileSync("reports/o10-swing.csv", "utf8").trim().replaceAll("\r\n", "\n"));
});
