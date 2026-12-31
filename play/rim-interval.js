import { broadcast, recordedPass, surfacePlan } from "./sweep-records.js";
import { catchPatches, receivingPalms } from "./check-sweeps.js";
import { confirm, handContact } from "./review-reception.js";
import { referenceReceiver } from "./rehearse.js";
import { surfaceReview } from "./check-airborne-contact.js";

// Isolate O9's two poses at the capsule warning. The other 13 runners must
// have the same approach available in the independently checked team play.
export async function rimInterval(group, hz) {
  const plan = surfacePlan(group);
  const play = await referenceReceiver(plan, { hz, inspectSurfaces: [9] });
  if (play.decisions.length || play.touch?.ids.join() !== "9" ||
      play.shift || play.contact || play.ground !== undefined)
    throw Error("Expected the disputed reach by O9");
  const pair = { history: play.history.slice(-2), surfaces: play.surfaces.slice(-2) };
  return surfaceReview({ ...play, ...pair }, { ...plan, pass: plan.number },
    [9], "O12", hz, group);
}

// Keep the last clear and first intersecting poses from the stamped
// fourteen-player run. O9's hands and the rim share the same clock.
export async function closingHands(group, hz) {
  if (!broadcast.includes(group)) throw Error("Unknown camera fit");
  const { record } = recordedPass(group, hz, "rim");
  const clock = [];
  let patches, rim;
  const run = await confirm(group, hz, "rim", (tick, roster, items) => {
    if (tick < record.length - 2) return;
    const arms = items[8][1], plate = items.at(-1)[1];
    const xyz = plate.attributes.position.array;
    patches ??= catchPatches(roster[8].rig.skinnedMesh);
    rim ??= Array.from(plate.index.array);
    clock.push({ tick, stamp: record[tick].stamp,
      palms: receivingPalms(patches, arms.attributes.position.array),
      disc: Buffer.from(xyz.buffer, xyz.byteOffset, xyz.byteLength).toString("base64"),
    });
  });
  return { ...handContact(run, group, hz), faces: patches.map((h) => h.faces), rim, clock };
}

if (import.meta.main) {
  const hands = process.argv[2] === "--hands";
  const run = hands ? closingHands : rimInterval;
  for (const name of hands ? broadcast : process.argv.slice(2)) for (const hz of [120, 240])
    console.log(JSON.stringify(await run(name, hz)));
}
