import { deepStrictEqual } from "node:assert";
import { gzipSync } from "node:zlib";
import { comparison, rosterErrors } from "./check-whole.js";
import { reviewedStrides } from "./reviewed-strides.js";
import { pincers, surfacePlan } from "./sweep-records.js";
import { wholeScore } from "./whole-score.js";
import { groundReview } from "./surface-film.js";

// The camera needs the skinned pose, including the precise hip offset,
// even when two runs put an athlete at the same point on the field.
export function fieldPose(pose) {
  const joints = Buffer.from(pose.rotations.buffer, pose.rotations.byteOffset, pose.rotations.byteLength);
  return {
    pos: pose.pos.toArray(), rotation: pose.rotation.toArray(),
    hip: pose.hip.toArray(), joints: joints.toString("base64"),
  };
}

function shirt(player, pose, head, turf) {
  if (turf.id !== player.id) throw Error("Missing athlete on turf");
  return { player, head, turf, ...fieldPose(pose) };
}

export function receiverTrial(run) {
  const steps = [];
  const shared = run.history.map(({ players, landmarks, ...disc }, i) => {
    const squad = players.map((p, j) =>
      shirt(p, run.poses[i].get(p.id), landmarks.get(p.id).head, run.turf[i][j]));
    const receiver = squad.find((s) => s.player.id === 9);
    const jump = run.jumps[i].find((p) => p.id === 9);
    if (!jump || !receiver || squad.length !== 14) throw Error("Missing O9 in the high pass");
    steps.push({ receiver, jump });
    return { disc, others: squad.filter((s) => s !== receiver) };
  });
  const { contact, shift, touch, ground, trial, capsules, supportFault } = run;
  return { field: shared, trial: { steps, contact, shift, touch, ground, trial, capsules, supportFault } };
}

function verifyFeet(run, summary, support) {
  const { hz, through, method } = summary;
  const table = support.filter((p) => p.method === method && p.hz === hz);
  deepStrictEqual(table.map((p) => p.id), run.lineup.map((p) => p.id));
  const { below, lowest, worst, crossed, firstCross, wrist } = groundReview(run.turf, through, hz);
  const reach = table.reduce((a, b) => a.wristStep < b.wristStep ? b : a);
  if (crossed !== table.filter((p) => p.crossings > 0).length || wrist.id !== reach.id ||
      wrist.tick !== reach.wristTick || wrist.side !== reach.wristSide || wrist.step !== reach.wristStep ||
      table.some((p) => {
        const ticks = run.turf.slice(0, p.ticks).map((f) => f[p.id - 1]);
        const first = ticks.findIndex((r) => r.crossing);
        const hit = ticks[first]?.crossing;
        return ticks.filter((r) => r.crossing).length !== p.crossings ||
          first !== (p.firstCross ?? -1) || (first >= 0 && (!firstCross || first < firstCross.tick ||
            ["left", "right", "faceL", "faceR"].some((k) => hit[k] !== p[k])));
      })) throw Error("Stale hand measurements for " + method + " at " + hz + " Hz");
  const step = table.reduce((a, b) => a.step < b.step ? b : a);
  if (table.some((p) => p.ticks !== Math.floor(through * hz + 1e-9) + 1) ||
      below !== table.filter((p) => p.below > 0).length ||
      Math.abs(lowest - Math.min(...table.map((p) => p.low))) > 1e-8 ||
      worst.tick !== step.stepTick || worst.id !== step.id || worst.side !== step.stepSide ||
      Math.abs(worst.step - step.step) > 1e-8)
    throw Error("Stale foot support results for " + method + " at " + hz + " Hz");
}

export async function receptionFilm(reviews, hz, support) {
  const cuts = {};
  let field, lineup;
  const trials = reviews.filter((r) => r.summary.hz === hz);
  const pincer = trials[0]?.summary.method === "pincer";
  if (pincer) {
    deepStrictEqual(trials.map((r) => r.summary.method), pincers);
    trials.sort((a, b) => b.record.length - a.record.length);
  } else if (trials[0]?.summary.method !== "pace") throw Error("Missing running control for O9");
  for (const { record, summary, runners } of trials) {
    const { method } = summary;
    const plan = surfacePlan(method);
    const { check, track } = comparison(plan, "opening");
    const run = await reviewedStrides(plan, { hz }, record);
    verifyFeet(run, summary, support);
    if (pincer && run.turnFault) throw Error("Joint discontinuity on the O12 approach");
    if (pincer && (run.supportFault || support.some((q) => q.method === method && q.hz === hz && q.stanceChange !== 0)))
      throw Error("The O12 approach loses a planted foot");
    if (pincer && run.turf.some((team) => team.some((p) => p.crossing)))
      throw Error("Hands cross during the pincer approach");
    const score = wholeScore(plan, check, track, run, hz);
    for (const [key, value] of Object.entries(score.summary))
      deepStrictEqual(summary[key], value, "Inconsistent reception review " + method + " / " + key);
    deepStrictEqual(runners, rosterErrors(run, score).map((r) => ({ ...r, method })));
    lineup ??= run.lineup;
    deepStrictEqual(lineup, run.lineup);
    const { field: shared, trial } = receiverTrial(run);
    // The broadcast uses a separate throw. Only share the other thirteen
    // athletes after checking their entire approach to the disputed catch.
    deepStrictEqual(run.trial, summary.variant);
    if (run.trial === "rim") {
      deepStrictEqual(run.capsules.length, summary.capsules);
      deepStrictEqual(run.capsules[0].t, summary.capsuleAt);
      field ??= shared;
      deepStrictEqual(shared.map((s) => s.others), field.slice(0, shared.length).map((s) => s.others));
      trial.flight = shared.map((s) => s.disc);
    } else if (field) deepStrictEqual(shared, field.slice(0, shared.length));
    else field = shared;
    cuts[method] = trial;
    console.log("Reviewed", method, hz, "Hz", trial.steps.length, "poses per player");
  }
  return gzipSync(JSON.stringify({ hz, field, lineup, cuts })).toString("base64");
}
