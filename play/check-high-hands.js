import { once } from "node:events";
import { csvFormat, cross, mean } from "d3";
import { writeFileSync } from "node:fs";
import { Vector3 } from "three";
import { catchPosture } from "./check-catches.js";
import { surfaceReview } from "./check-airborne-contact.js";
import { measuredFlight } from "./observed-flight.js";
import { crossings } from "./receive-grid.js";
import { arrivalBracket, receiveOrder, receivingPlane } from "./receive-orders.js";
import { referenceReceiver } from "./rehearse.js";
import { broadcast, surfacePlan } from "./sweep-records.js";
import { openingFlight } from "./throw-order.js";

// Hold the route, takeoff, sightline and launch on O12's filmed pass.
// The mock coach can ask for a shared target or one edge per hand.
export function highHands(group, grip, bank, order) {
  if (!broadcast.includes(group) || !["edges", "paired", "parallel", "pincer"].includes(grip))
    throw Error("Unknown O9 high catch");
  const plan = surfacePlan(group);
  if (order) {
    const { aim, lead, turn } = order;
    const { jumpAt } = plan.reception;
    plan.reception = { ...receiveOrder(plan, 9, aim, lead, turn), jumpAt };
  }
  const cue = plan.reception;
  if (grip === "pincer") {
    plan.catchRun = "swing";
    delete cue.grip;
  } else cue.grip = grip;
  delete cue.plane;
  if (bank) {
    const aim = order?.aim ?? mean(arrivalBracket(plan));
    const { samples: [sample] } = measuredFlight(openingFlight(plan), [aim], 1 / 120);
    if (!sample || new Vector3(...cue.reach).distanceTo(new Vector3().fromArray(sample)) > 1e-8)
      throw Error("O9 crossing changed");
    cue.plane = receivingPlane(sample, new Vector3(...cue.incoming));
    if (!cue.plane) throw Error("No bank for the high pass");
  }
  return plan;
}

export async function highAttempt(group, grip, bank, hz, order) {
  const plan = highHands(group, grip, bank, order);
  const run = await referenceReceiver(plan, { hz, inspectBody: true, inspectJump: true,
    inspectSurfaces: [9], finalSurfaceOnly: true, bake: true });
  const end = run.history.at(-1);
  if (run.decisions.length || run.contact || run.ground != null || run.lineup.length !== 1 ||
      run.lineup[0].id !== 9 || (!order && run.jumps.at(-1)[0].technique !== "sky"))
    throw Error("Wrong O9 approach");
  const review = surfaceReview({ ...run, history: [end] }, { ...plan, pass: 4 },
    [9], "O12", hz, "high catch").clock[0];
  const posture = catchPosture(run.lineup[0], run.poses.at(-1).get(9),
    new Vector3(...plan.reception.reach), end, run.surfaces[0].bodies[0]);
  const trial = { group, grip, bank, hz };
  const summary = { ...trial, tick: run.history.length - 1, t: end.t,
    fault: run.shift?.kind, clashL: run.shift?.left, clashR: run.shift?.right,
    ...order, technique: run.jumps.at(-1)[0].technique, hands: run.jumps.at(-1)[0].hands,
    warning: !!run.touch, parts: review.joint, gap: review.distance, ...posture };
  const clock = run.history.slice(0, -1).filter((r) => r.t >= plan.reception.jumpAt).map((r) => {
    const body = r.landmarks.get(9);
    const row = { ...trial, t: r.t };
    for (const [part, point] of Object.entries({ left: body.hand_L, right: body.hand_R, plate: r.disc }))
      [row[part + "X"], row[part + "Height"], row[part + "Y"]] = point;
    return row;
  });
  return { summary, clock };
}

if (import.meta.main && ["--orders", "--pincers"].includes(process.argv[2])) {
  const plan = surfacePlan("broadcast");
  const times = [...crossings(plan), ...crossings(plan, true)];
  const offers = process.argv[2] === "--pincers" ?
    [["pincer", false], ["pincer", true]] : [["parallel", false], ["edges", false]];
  for (const [aim, lead, turn, [grip, bank], group, hz] of cross(times, [0.15, 0.25], [false, true],
    offers, broadcast, [120, 240])) {
    const result = await highAttempt(group, grip, bank, hz, { aim, lead, turn });
    if (!process.stdout.write(JSON.stringify(result) + "\n")) await once(process.stdout, "drain");
  }
} else if (import.meta.main) {
  const trials = [], frames = [];
  for (const group of broadcast) for (const grip of ["edges", "paired", "parallel"])
    for (const bank of [false, true]) for (const hz of [120, 240]) {
      const { summary, clock } = await highAttempt(group, grip, bank, hz);
      trials.push(summary);
      frames.push(...clock);
      console.log(group, grip, bank, hz, summary.tick, summary.fault ?? summary.parts);
    }
  writeFileSync("reports/high-hands.csv", csvFormat(trials) + "\n");
  writeFileSync("reports/high-hand-poses.csv", csvFormat(frames) + "\n");
}
