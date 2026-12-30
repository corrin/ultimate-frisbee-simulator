import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { autoType, csvParse, max } from "d3";
import plans from "../examples/registered.json" with { type: "json" };
import lens from "../examples/field-view.json" with { type: "json" };
import { fieldLens, fieldPixels } from "./field-view.js";
import { splitMiss, sunSights, teamEvidence, timedReleases } from "./sun-throws.js";
import { shutterFlight } from "./throw-camera.js";
import { isolatedThrow } from "./throw-order.js";

const audit = csvParse(readFileSync("reports/sun-disc120-transfer.csv", "utf8"), autoType)
  .filter((p) => p.lens === "fixed" && p.light === "both");
const team = csvParse(readFileSync("reports/sun-check.csv", "utf8"), autoType)
  .filter((p) => p.lens === "fixed" && p.light === "both");

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + " disagrees with " + b);

test("early orders and full throws use the same late exposures and both physics clocks", () => {
  for (const p of plans) {
    const releases = timedReleases(p);
    assert.equal(releases.length, 7);
    for (const order of releases.slice(0, -1)) {
      const readings = sunSights(p, order.video);
      for (const hz of [120, 240]) {
        const { exposures, ground } = isolatedThrow(order.launch, readings, hz);
        const stats = splitMiss(exposures, order.through);
        const match = audit.filter((r) => r.clip === p.clip && r.number === p.number &&
          r.model === "disc" + hz && r.method === order.id.split("-")[0] && r.early === (order.early ? "True" : "False"));
        assert.ok(match.length > 0);
        if (ground != null) {
          close(ground, match[0].ground);
          assert.equal(stats.later, null);
        } else {
          assert.equal(match.length, order.early ? 2 : 1);
          close(stats.fit, match[0].worst);
          if (order.early) close(stats.later, match[1].worst);
          else assert.equal(stats.later, null);
        }
      }
    }
  }
});

test("the team launch is checked separately against the disc, ground shadow and both 3D estimates", () => {
  for (const p of plans) {
    const card = timedReleases(p).at(-1);
    const ref = team.filter((r) => r.clip === p.clip && r.number === p.number);
    const { exposures } = isolatedThrow(card.launch, sunSights(p, card.video), 120);
    assert.equal(exposures.length, ref.length);
    assert.ok(max(exposures, (e) => e.miss) > 0.1);
    for (const [i, e] of exposures.entries()) {
      assert.equal(e.video, ref[i].video);
      for (const [a, b] of [["plate", "plate"], ["shade", "shade"], ["point", "midpoint"],
        ["image", "image"], ["miss", "worst"]]) {
        if (ref[i][b] == null) assert.equal(e[a], null);
        else close(e[a], ref[i][b]);
      }
    }
  }
});

test("when the plate crosses O12's shirt only its shadow is measured", () => {
  const play = plans.find((p) => p.clip === 2);
  const order = timedReleases(play)[0];
  const sight = sunSights(play, order.video);
  const { exposures } = isolatedThrow(order.launch, sight, 120);
  const frames = shutterFlight(play, order.launch, exposures, null, 120, order.video, true);
  assert.equal(frames.length, 42);
  assert.deepEqual(frames.slice(0, 6).map((s) => [s.video, !!s.mark, !!s.shade]), [
    [397, true, false], [398, true, false], [399, false, true], [400, false, true],
    [401, true, true], [402, true, true],
  ]);
  const [x, y] = lens.passes["2-4"].light;
  for (const { game, foot, check, shade } of frames) {
    close(foot[0], game[0] + x * game[1]);
    close(foot[2], game[2] + y * game[1]);
    assert.equal(foot[1], 0);
    if (!shade || !check) continue;
    const projected = fieldPixels(fieldLens(), sight[check.i].shade.origin.toArray());
    projected.forEach((u, axis) => close(u, shade[axis]));
  }
  assert.throws(() => sunSights(play, 400), /Unknown release/);
  assert.throws(() => shutterFlight(play, order.launch, exposures, null, 120), /coverage/);
  const thrownDown = { ...order.launch, position: [85, 0.01, 35] };
  const drop = isolatedThrow(thrownDown, sight, 120);
  assert.equal(drop.ground, 0);
  assert.equal(splitMiss(drop.exposures, 419).later, null);
  assert.ok(shutterFlight(play, thrownDown, drop.exposures, null, 120, order.video, true)
    .every((s) => !s.foot && !s.game));
});

test("a team score stops before the dispute and includes the two earlier O12 pairs", () => {
  const play = plans.find((p) => p.clip === 2);
  const open = teamEvidence(play, 120, 0);
  assert.equal(open.before, 4);
  assert.equal(open.first, 0);
  assert.equal(open.count, 1);
  assert.ok(open.peak > 0.32);
  for (const p of plans) {
    const act = timedReleases(p).at(-1);
    const refs = team.filter((r) => r.clip === p.clip && r.number === p.number);
    const through = 0.25;
    const live = refs.filter((r) => (r.video - act.video) * 1001 / 30000 <= through);
    const trial = teamEvidence(p, 120, through);
    assert.equal(trial.count, live.length);
    assert.ok(trial.count < refs.length);
    close(trial.peak, max(live, (r) => r.worst));
  }
});
