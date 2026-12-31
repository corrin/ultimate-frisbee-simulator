import { mkdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { csvFormat } from "d3";
import { surfaceReview } from "./check-airborne-contact.js";
import { discToHands } from "./catch-hands.js";
import { laneRig } from "./lane-rig.js";
import { receiverTrial } from "./project-strides.js";
import { gripGap } from "./reception-gap.js";
import { reviewedStrides } from "./reviewed-strides.js";
import { recordedPass, surfacePlan } from "./sweep-records.js";

function meetingPoints(run, hz) {
  const envelope = new Map(run.capsules?.map(({ t, ids }) => [t, ids.join(" ")]));
  return run.history.map((frame, tick) => {
    const { t } = frame;
    const p = frame.players.find((q) => q.id === 9);
    const body = frame.landmarks.get(9);
    const row = { hz, tick, t, vx: p.vx, vy: p.vy,
      ...(run.capsules?.[0]?.t === 0 && { envelope: envelope.get(t) }),
      low: run.turf[tick][8].low, ...gripGap(frame, 9) };
    for (const [part, xyz] of Object.entries({
      hips: body.thigh_L.map((v, k) => (v + body.thigh_R[k]) / 2),
      head: body.head, left: body.hand_L, right: body.hand_R, plate: frame.disc,
      shoulderL: body.upperArm_L, shoulderR: body.upperArm_R,
      ankleL: body.foot_L, ankleR: body.foot_R,
    })) [row[part + "X"], row[part + "Height"], row[part + "Y"]] = xyz;
    row.runnerX = p.x;
    row.runnerY = p.y;
    return row;
  });
}

export async function confirm(group, hz, variant, inspectStance) {
  const plan = surfacePlan(group);
  const { summary, record } = recordedPass(group, hz, variant);
  const run = await reviewedStrides(plan, { hz, inspectStance }, record);
  return verifyReview(run, summary, variant);
}

export function verifyReview(run, summary, variant) {
  if (run.decisions.length || run.contact || run.shift || run.ground !== undefined ||
      run.trial !== variant || run.touch?.t !== summary.stopAt || run.touch?.ids.join() !== "9" ||
      (variant === "rim" && (run.capsules[0]?.t !== summary.capsuleAt ||
        run.capsules.length !== summary.capsules)))
    throw Error("Inconsistent reception verdict");
  return run;
}

// At an intersection the distance is zero for every penetrating triangle.
// Identify all O9 skin regions involved, including both hands if applicable.
export function handContact(run, group, hz) {
  const plan = surfacePlan(group);
  const last = run.history.at(-1);
  if (run.trial !== "rim" || run.touch?.t !== last.t || run.surfaces.length !== 1 ||
      run.surfaces[0].t !== last.t || run.surfaces[0].bodies[0].id !== 9)
    throw Error("Missing final O9 contact pose");
  const sample = surfaceReview({ ...run, history: [last] },
    { ...plan, pass: plan.number }, [9], "O12", hz, group).clock[0];
  if (!sample.intersect || sample.distance !== 0 || !sample.joint)
    throw Error("Missing O9 intersection in the reviewed pose");
  const player = run.lineup.find((p) => p.id === 9);
  const rig = laneRig(player);
  try {
    const { position } = run.surfaces[0].bodies[0];
    const [leftGap, rightGap] = discToHands(rig.skinnedMesh)({ attributes: { position } }, last);
    const { technique, hands } = run.jumps.at(-1).find((r) => r.id === 9);
    return { group, hz, tick: run.history.length - 1, t: sample.t,
      triangles: sample.faces, joints: sample.joint, technique, hands, leftGap, rightGap,
      ...gripGap(last, 9) };
  } finally {
    rig.dispose();
  }
}

export async function saveReception(group, variant, getRun, folder = "artifacts/high-camera") {
  mkdirSync(folder, { recursive: true });
  const rows = [], contacts = [];
  for (const hz of [120, 240]) {
    const run = await getRun(hz);
    const { field, trial } = receiverTrial(run);
    const data = { hz, field, lineup: run.lineup, cuts: { [group]: trial } };
    const target = folder + "/" + group + "-" + variant + "-" + hz + ".json.gz";
    writeFileSync(target, gzipSync(JSON.stringify(data)));
    console.log(target, run.touch.t, run.capsules);
    rows.push(...meetingPoints(run, hz));
    if (variant === "rim") contacts.push(handContact(run, group, hz));
  }
  if (contacts.length) writeFileSync("reports/" + group + "-rim-intersection.csv", csvFormat(contacts) + "\n");
  writeFileSync("reports/" + group + "-" + variant + "-reach.csv", csvFormat(rows) + "\n");
}

if (import.meta.main) {
  const [group = "broadcast", variant = "rim", folder] = process.argv.slice(2);
  await saveReception(group, variant, (hz) => confirm(group, hz, variant), folder);
}
