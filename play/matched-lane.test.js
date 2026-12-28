import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { autoType, csvParse, groups, mean, quantile } from "d3";
import { laneMotion } from "./lane-motion.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };

test("matched poses follow the lane clock and cannot replace a different player path", () => {
  const source = laneMotion();
  const tracking = passage(play);
  const runs = csvParse(
    readFileSync("reports/matched-lane.csv", "utf8"),
    autoType,
  );
  assert.equal(runs.length, source.length * 3);
  assert.deepEqual(
    new Set(runs.map((r) => r.query)),
    new Set(["spring", "constant", "lane"]),
  );
  for (const [query, rows] of groups(runs, (r) => r.query)) {
    const result = [];
    for (const [id, frames] of groups(rows, (r) => r.id)) {
      const expected = source.filter((r) => r.id === id);
      assert.equal(frames.length, 109);
      const base = [],
        candidate = [];
      for (const [i, r] of frames.entries()) {
        const {
          dx,
          dz,
          drift,
          clip,
          transitions,
          Left,
          Right,
          query,
          toes,
          ...input
        } = r;
        assert.ok([null, "L", "R", "LR"].includes(toes));
        assert.ok(Number.isInteger(clip) && clip >= 0 && clip < 6);
        assert.ok(Number.isInteger(transitions) && transitions >= 0);
        const { joints, ...motor } = expected[i];
        assert.deepEqual(input, motor);
        assert.ok(
          [Left, Right].every((a) => Number.isFinite(a) && a >= 0 && a <= 180),
        );
        const x = frames[0].x + dx,
          z = frames[0].z + dz;
        assert.ok(Math.abs(Math.hypot(r.x - x, r.z - z) - drift) < 0.00001);
        if (i % 6) continue;
        const obs = tracking[i / 6].players.find((p) => p.id === id);
        base.push(Math.hypot(obs.x - r.x, obs.y - r.z));
        candidate.push(Math.hypot(obs.x - x, obs.y - z));
      }
      result.push({
        id,
        base: quantile(base, 0.95),
        candidate: quantile(candidate, 0.95),
        drift: quantile(frames, 0.95, (r) => r.drift),
      });
    }
    assert.equal(result.length, 13);
    const arms = rows
      .filter((r) => r.team === 0 && Math.floor(Math.hypot(r.vx, r.vz)) === 4)
      .flatMap((r) => [r.Left, r.Right]);
    const planted = rows.filter(
      (r) => r.t > 0 && r.plant && r.toes?.length === 1,
    );
    const opposite = planted.filter((r) => r.plant !== r.toes);
    const [meanError, wins, drifting, elbow, comparable, opposed] = {
      spring: ["3.659", 3, 12, "44.3", 390, 151],
      constant: ["3.371", 4, 12, "57.2", 336, 151],
      lane: ["5.415", 0, 13, "87.0", 222, 129],
    }[query];
    assert.equal(mean(result, (r) => r.base).toFixed(3), "2.234");
    assert.equal(mean(result, (r) => r.candidate).toFixed(3), meanError);
    assert.equal(result.filter((r) => r.candidate < r.base).length, wins);
    assert.equal(result.filter((r) => r.drift > 0.5).length, drifting);
    assert.equal(arms.length, 128);
    assert.equal(quantile(arms, 0.05).toFixed(1), elbow);
    assert.equal(rows.filter((r) => r.plant && r.t > 0).length, 816);
    assert.equal(planted.length, comparable);
    assert.equal(opposite.length, opposed);
  }
});
