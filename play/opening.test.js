import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { autoType, csvParse, max, median } from "d3";
import plays from "../examples/opening.json" with { type: "json" };
import previous from "../examples/registered.json" with { type: "json" };
import { compareTurns, photographs } from "./check-facing.js";
import { comparison, surfaceLimit } from "./check-whole.js";
import { startTrial } from "./opening.js";
import { referencePass } from "./rehearse.js";
import { teamEvidence } from "./sun-throws.js";
import { target, wholeScore } from "./whole-score.js";

const [plan] = plays;
const reference = previous.find((p) => p.clip === plan.clip && p.number === plan.number);
const report = (name) => csvParse(readFileSync("reports/opening-" + name + ".csv", "utf8"), autoType);

test("O12's earlier throw and all fourteen movement requests share one exposure clock", () => {
  const fits = JSON.parse(readFileSync("reports/opening-cuts.json", "utf8"));
  const trial = startTrial(fits);
  assert.equal(trial.releaseVideo, 397);
  assert.equal(trial.orders.length, 14);
  assert.throws(() => startTrial({ ...fits, releaseVideo: 398 }), /times differ/);
  assert.throws(() => comparison({ ...plan, lineupLag: 0 }, "opening"), /clocks/);
  for (const r of report("approaches").filter((r) => r.chosen && r.hz === 120)) {
    trial.orders.find((p) => p.id === r.a).runInTicks = r.first;
    trial.orders.find((p) => p.id === r.b).runInTicks = r.second;
  }
  assert.deepEqual(trial, plan);
  const { track } = comparison(plan, "opening");
  assert.ok(track[0].t < 0);
  assert.equal(track[1].t, 2 * 1001 / 30000);
  const published = comparison(plan).track;
  for (const [i, row] of track.entries()) {
    assert.equal(row.players.length, 14);
    for (const p of row.players) if (![1, 4, 6].includes(p.id))
      assert.deepEqual(p, published[i].players.find((q) => q.id === p.id));
  }
});

for (const hz of [120, 240]) {
  test(`the earlier O12 attempt stops before D7 and O11 at ${hz} Hz`, async () => {
    const run = await referencePass(plan, { hz, inspectBody: true });
    const { track, check } = comparison(plan, "opening");
    const limit = surfaceLimit(plan, run, hz, "opening");
    const score = wholeScore(plan, check, track, run, hz, limit);
    const s = score.summary;
    assert.equal(run.decisions.length, 0);
    assert.equal(s.ids, "7 11");
    assert.equal(s.through, 118 / 120);
    assert.ok(Math.abs(s.stopAt * hz - (hz === 120 ? 119 : 237)) < 1e-10);
    assert.equal(s.lineups, 10);
    assert.equal(s.expectedLineups, 15);
    assert.equal(s.firstBreach, 0);
    assert.equal(s.offender, "D3");
    assert.ok(s.observedPlayerPeak > target && s.playerPeak < 0.108);
    assert.ok(s.releaseGap > 0.55 && s.releaseGap < 0.56);
    const saved = report("play").find((r) => r.hz === hz);
    for (const k of ["sharedRayPeak", "sharedExposurePeak", "releaseGap", "playerPeak", "jointDiscPeak"])
      assert.equal(s[k], saved[k]);
    const team = teamEvidence(plan, hz, s.through);
    assert.equal(team.before, 0);
    assert.equal(team.count, 27);
    assert.equal(s.sharedRays + s.sharedExposures, team.count);
    assert.ok(team.peak < target && team.peak > 0.081);
    assert.ok(team.samples.every((p) => p.t < s.stopAt));

    const base = await referencePass(reference, { hz, inspectBody: true });
    const before = comparison(reference);
    const registration = wholeScore(reference, before.check, before.track, base, hz,
      surfaceLimit(reference, base, hz, "registered"));
    const angles = compareTurns(plan, hz, photographs(), base.history.slice(0, registration.ticks.length),
      run.history.slice(0, score.ticks.length));
    const views = angles.filter((r) => r.supported && r.set === "check" &&
      r.beforeError != null && r.afterError != null);
    assert.equal(views.length, 17);
    assert.ok(median(views, (r) => r.beforeError) > 23);
    assert.ok(median(views, (r) => r.afterError) < 19);
    assert.ok(max(views, (r) => r.afterError) < 38);
  });
}
