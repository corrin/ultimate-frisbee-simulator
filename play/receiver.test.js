import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { autoType, csvParse, quantile } from "d3";
import { passage } from "./recording.js";
import { receiverRun } from "./receiver.js";
import { bendOrder, receiverPoints } from "./bends.js";

const read = (name) =>
  csvParse(readFileSync("reports/" + name + ".csv", "utf8"), autoType);
test("the 23 receiver cases keep the same endpoint and replay both starts and sparse turns", () => {
  const rows = read("receptions").filter((r) => !r.exclude);
  const rolling = read("reception-starts"),
    turns = read("reception-bends");
  assert.equal(rows.length, 23);
  assert.equal(rolling.length, 22);
  assert.equal(turns.length, 46);
  let cues = 0;
  for (const { clip, frame, id, targetX, targetZ, ...report } of rows) {
    assert.ok(clip >= 1 && clip <= 5);
    const ref = passage({ source: "2_" + clip, start: frame - 23, end: frame });
    const player = (f) => f.players.find((p) => p.id === id);
    const observed = ref.slice(5).map(player),
      lead = player(ref[0]);
    assert.equal(ref.at(-1).holder, id);
    const order = { id, targetX, targetZ, mode: "run" };
    const cue = bendOrder(receiverPoints(observed), targetX, targetZ);
    if (cue) cues++;
    const same = (r) => r.clip === clip && r.frame === frame && r.id === id;
    for (const name of ["baseline", "settled"]) {
      const stop = name === "settled" ? id : undefined;
      const p95 = (run) =>
        quantile(
          run.samples.map((p, i) =>
            Math.hypot(p.x - observed[i].x, p.y - observed[i].y),
          ),
          0.95,
        );
      const direct = receiverRun(observed[0], order, stop);
      assert.equal(p95(direct), report[name]);
      if (ref.slice(0, -1).some((f) => f.holder === id))
        assert.ok(!rolling.find(same));
      else
        assert.equal(
          p95(receiverRun(observed[0], order, stop, lead)),
          rolling.find(same)[name],
        );
      const extra = receiverRun(observed[0], order, stop, null, cue);
      const comparison = turns.find((r) => same(r) && r.name === name);
      assert.equal(p95(extra), comparison.redirectedP95);
      assert.equal(extra.shifts, comparison.redirectedShifts);
      if (!cue) assert.deepEqual(extra, direct);
      else {
        const straight = receiverRun(
          observed[0],
          { ...order, targetX: cue.targetX, targetZ: cue.targetZ },
          stop,
        );
        assert.deepEqual(
          extra.samples.slice(0, cue.index + 1),
          straight.samples.slice(0, cue.index + 1),
        );
      }
    }
  }
  assert.equal(cues, 15);
});
