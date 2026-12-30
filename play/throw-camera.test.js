import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import plans from "../examples/registered.json" with { type: "json" };
import lens from "../examples/field-view.json" with { type: "json" };
import { fieldLens, fieldPixels } from "./field-view.js";
import { comparison } from "./check-whole.js";
import { shutterFlight, viewWindow } from "./throw-camera.js";
import { fittedLaunch, isolatedThrow, observations, openingFlight } from "./throw-order.js";
import { sameStateTrials } from "./throw-choices.js";

test("the game and TDisc share a release and stay in the crop at every filmed exposure", () => {
  const camera = fieldLens();
  for (const plan of plans) {
    const views = observations(plan, comparison(plan).check);
    const trials = sameStateTrials(plan);
    assert.equal(trials.length, 2);
    for (const trial of trials) {
      const launch = trial.fit === "game" ? plan.launch : fittedLaunch(trial.order);
      assert.deepEqual(openingFlight({ launch }), trial.opening);
      for (const hz of [120, 240]) {
        const { exposures, ground } = isolatedThrow(launch, views, hz);
        const shots = shutterFlight(plan, launch, exposures, trial, hz);
        const box = viewWindow(shots, camera);
        assert.equal(shots[0].video, lens.passes[plan.clip + "-" + plan.number].video);
        assert.equal(shots.at(-1).video, exposures.at(-1).video);
        assert.equal(shots.filter((v) => v.check).length, exposures.length);
        for (const [k, shot] of shots.entries()) {
          assert.ok(Math.abs(shot.t - k * 1001 / 30000) < 1e-12);
          assert.equal(shot.video, shots[0].video + k);
          if (shot.check && hz === 120) {
            const game = trial.game.positions[shot.check.i];
            assert.equal(Boolean(shot.game), Boolean(game));
            if (game) assert.ok(new Vector3(...game).distanceTo(new Vector3(...shot.game)) < 1e-7);
          }
          for (const point of [shot.mark, ...[shot.game, shot.tdisc].filter(Boolean)
            .map((p) => fieldPixels(camera, p))].filter(Boolean)) {
            assert.ok(point[0] >= box.x && point[0] < box.x + box.width);
            assert.ok(point[1] >= box.y && point[1] < box.y + box.height);
          }
          if (ground != null && shot.t >= ground) {
            assert.equal(shot.game, undefined);
            assert.equal(shot.separation, null);
          }
        }
        if (plan.number === 1 && trial.fit === "game")
          assert.ok(shots.at(-1).separation > 4.30);
        if (plan.number === 1 && trial.fit === "TDisc") {
          assert.ok(ground < 1.74);
          assert.ok(shots.at(-1).tdisc && shots.at(-1).mark);
        }
      }
    }
  }
});

test("no film sample is invented at the nominal push release or shifted by one shutter", () => {
  const plan = plans.find((p) => p.clip === 5 && p.number === 2);
  const views = observations(plan, comparison(plan).check);
  const { exposures } = isolatedThrow(plan.launch, views, 120);
  const shots = shutterFlight(plan, plan.launch, exposures, null, 120);
  assert.equal(shots[0].video, 410);
  assert.ok(shots[0].mark && shots[0].game);
  assert.equal(shots[0].check, undefined);
  assert.equal(shots.at(-1).video, 428);
  exposures[0].t += 1001 / 30000;
  assert.throws(() => shutterFlight(plan, plan.launch, exposures, null, 120), /different clocks/);
});
