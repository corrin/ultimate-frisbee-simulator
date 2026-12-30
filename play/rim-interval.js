import { surfacePlan } from "./sweep-records.js";
import { receiverOnly } from "./rehearse.js";
import { surfaceReview } from "./check-airborne-contact.js";

// Isolate O9's two poses at the capsule warning. The other 13 runners must
// have the same approach available in the independently checked team play.
export async function rimInterval(group, hz) {
  const plan = surfacePlan(group);
  const play = await receiverOnly(plan, { hz, inspectSurfaces: [9] });
  if (play.decisions.length || play.touch?.ids.join() !== "9" ||
      play.shift || play.contact || play.ground !== undefined)
    throw Error("Expected the disputed reach by O9");
  const pair = { history: play.history.slice(-2), surfaces: play.surfaces.slice(-2) };
  return surfaceReview({ ...play, ...pair }, { ...plan, pass: plan.number },
    [9], "O12", hz, group);
}

if (import.meta.main) {
  for (const name of process.argv.slice(2)) for (const hz of [120, 240])
    console.log(JSON.stringify(await rimInterval(name, hz)));
}
