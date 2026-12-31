import { writeFileSync } from "node:fs";
import { csvFormat } from "d3";
import { Vector3 } from "three";
import { receivingStation, receiveAt } from "./catch-drill.js";
import { catchPosture } from "./check-catches.js";
import { surfaceReview } from "./check-airborne-contact.js";
import { discSweep, intersectsPlate } from "./disc-eyes.js";

// Compare arm orders on the actual plate at the endpoints. A candidate
// still needs IPC on the moving disc and both hands at both clock rates.
function sampledPlate({ roster, bodies, disc, tick }) {
  const [receiver] = roster;
  if (bodies.length !== 1 || roster.length !== 1 || bodies[0].id !== 9)
    throw Error("Expected O9 at the clap station");
  const hit = discSweep(disc.pos, disc.pos).intersectsBox(receiver.bounds) &&
    intersectsPlate(receiver.surface(tick), disc);
  return { tick, pairs: 1, rim: true, warnings: hit ? [{ ids: [bodies[0].id] }] : [] };
}

function orders() {
  const menu = [];
  // Aim down the line or take the plate's pitch. Compare either hand on
  // top, the space between the knuckles and the angle of the fingers.
  for (const guide of ["plane", "plate"]) for (const above of ["L", "R"]) {
    for (const angle of [-15, 0, 15]) for (const spread of [0, .25]) {
      for (const depth of [-.5, 0, .5])
        menu.push({ guide, above, angle, spread, depth, lead: .1 });
    }
  }
  for (const angle of [0, 15, 30, 45, 60]) for (const spread of [0, .25, .5])
    for (const depth of [-.5, 0, .5])
      if (angle > 15 || spread === .5)
        menu.push({ guide: "plane", above: "L", angle, spread, depth, lead: .1 });
  return menu;
}

function closingOrders() {
  const menu = [];
  // The near quarter of the disc lies between a lower-hand lead and
  // an upper-hand lead. Repeat with the cue a full 120 Hz tick either way.
  for (const lead of [11 / 120, .1, 13 / 120]) for (const angle of [0, 15, -15])
    for (const spread of [0, .25]) for (const depth of [-.375, -.25, -.125])
      menu.push({ guide: "plate", above: "L", angle, spread, depth, lead });
  return menu;
}

export function clapGaps(frame) {
  const { hand_L, hand_R } = frame.landmarks.get(9);
  return { wrist: new Vector3(...hand_L).distanceTo(new Vector3(...hand_R)),
    vertical: hand_L[1] - hand_R[1] };
}

export async function checkClap(hz, request) {
  const station = receivingStation("middle");
  const run = await receiveAt(station, hz, {
    clap: request, inspectHands: false, inspectSurfaces: true, review: sampledPlate,
  });
  const frame = run.history.at(-1);
  const skin = run.surfaces.at(-1).bodies[0];
  const hands = catchPosture(run.lineup[0], run.poses.at(-1).get(9), new Vector3(...station.reach), frame, skin);
  const { joint, intersect } = surfaceReview(
    { ...run, history: [frame] }, station.source, [9], "O10", hz, "clap",
  ).clock[0];
  if (intersect !== !!run.touch || run.reference || run.contact || run.ground != null ||
      run.decisions.length || run.jumps.at(-1)[0].technique !== "pancake")
    throw Error("Incomplete O9 clap comparison");
  const stop = run.shift?.kind ?? (run.touch ? "overlap" : "miss");
  return {
    hz, ...request, stop, t: frame.t, tick: run.history.length - 1,
    left: run.shift?.left, right: run.shift?.right, joint: intersect ? joint : "",
    ...clapGaps(frame), ...hands,
  };
}

if (import.meta.main) {
  const rows = [];
  for (const hz of [120, 240]) {
    const groups = hz === 120 ? [orders(), closingOrders()] : [closingOrders()];
    for (const group of groups) {
      for (const choice of group) {
        const trial = await checkClap(hz, choice);
        rows.push(trial);
        if (rows.length % 15 === 0) console.log(hz, rows.length);
      }
    }
  }
  writeFileSync("reports/clap-orders.csv", csvFormat(rows) + "\n");
}
