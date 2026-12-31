import { test } from "node:test";
import assert from "node:assert/strict";
import { sum } from "d3";
import { publishedLimits } from "./check-lineups.js";
import { lineupLimits } from "./lineup-limits.js";
import { passage } from "./recording.js";

test("64 cm of contact space and two 10 cm allowances leave a strict 44 cm boundary", () => {
  const [f] = passage({ source: "2_2", start: 136, end: 136 });
  const [pair] = lineupLimits([f], 136);
  assert.deepEqual([pair.a, pair.b, pair.frame], ["D3", "O5", 136]);
  assert.equal(pair.space, 0.64);
  assert.ok(pair.required > 0.102 && pair.required < 0.103);
  const a = f.players.find((p) => p.id === 3), b = f.players.find((p) => p.id === 5);
  b.x = a.x + 0.44;
  b.y = a.y;
  assert.deepEqual(lineupLimits([f]), []);
  b.x -= 0.01;
  assert.equal(lineupLimits([f]).length, 1);
  assert.deepEqual(lineupLimits([{ ...f, t: -0.1 }]), []);
  assert.throws(() => lineupLimits([f, { ...f, players: f.players.slice(1) }]), /centres/);
});

test("two published runners in clip 13 occupy adjacent centimetres", () => {
  const { conflicts } = publishedLimits(13);
  const pair = conflicts.find((p) => p.frame === 328 && p.a === "O4" && p.b === "D14");
  assert.equal(pair.persists, true);
  assert.ok(Math.abs(pair.gap - Math.sqrt(2) / 100) < 1e-12);
  assert.ok(pair.required > 0.31);
});

test("the Q2 floor comes from unique lineups and allows for coordinate rounding", () => {
  const clips = Array.from({ length: 20 }, (_, i) => publishedLimits(i + 1).summary);
  assert.equal(clips.filter((s) => s.affected > 0).length, 19);
  assert.deepEqual(["lineups", "affected", "pairs", "persists"].map((k) => sum(clips, (s) => s[k])),
    [5728, 605, 639, 566]);
});
