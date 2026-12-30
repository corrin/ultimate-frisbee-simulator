import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { isDeepStrictEqual } from "node:util";
import { Matrix4 } from "three";
import { checks, broadcast, surfacePlan } from "./sweep-records.js";
import { mainJoint } from "./check-airborne-contact.js";
import { comparison, rosterErrors } from "./check-whole.js";
import { contactWindow, surfaceStamp } from "./reviewed-strides.js";
import { bodyOverlap } from "./disc-eyes.js";
import { compareStrides, rehearse } from "./rehearse.js";
import { markingStart } from "./marking.js";
import { wholeScore } from "./whole-score.js";

const field = new Matrix4();
const replayGroups = checks;
const runIns = new Map([["coverage", 0], ["wider", 0.01], ["narrower", -0.01], ["pace", 0.01], ["jump", 0.01], ["sky", 0.01],
  ...broadcast.map((name) => [name, 0.01])]);

// The other fourteen participants are numbered 1 to 14. Zero is the
// flying plate and can never be credited with possession.
export function sweepReview(exchange, record = false) {
  const sent = new Set();
  let previous;
  return async ({ roster, bodies, disc, tick, t, circle }) => {
    const { swept: all, pairs: candidates, items } = contactWindow(roster, bodies, disc, tick, previous);
    for (const p of all) {
      p.tree.geometry.boundsTree = p.tree;
      const { array } = p.tree.geometry.attributes.position;
      p.positions = Buffer.from(new Uint8Array(array.buffer, array.byteOffset, array.byteLength));
    }
    const checks = [], meshes = [];
    const pairs = all.length * (all.length - 1) / 2;
    for (const indices of candidates) {
      const [i, j] = indices;
      const a = all[i], b = all[j];
      for (const p of [a, b]) {
        if (sent.has(p.id)) continue;
        meshes.push({ id: p.id, faces: Array.from(p.tree.geometry.index.array) });
        sent.add(p.id);
      }
      const ids = [a.id, b.id];
      const first = {}, second = {};
      const closest = a.tree.closestPointToGeometry(b.tree.geometry, field, first, second);
      const joint = (k, hit) => {
        if (!all[k].id) return "disc";
        const { tree } = all[k];
        const mesh = roster[k].rig.skinnedMesh;
        const body = { index: tree.geometry.index, skin: mesh.geometry.attributes,
          joints: mesh.skeleton.bones.map((bone) => bone.name) };
        return mainJoint(body, tree.resolveTriangleIndex(hit.faceIndex));
      };
      const encode = (group) => indices.map((k) => group[k].positions.toString("base64"));
      checks.push({
        ids,
        positions: encode(all),
        prior: previous && encode(previous),
        three: bodyOverlap(a.tree, b.tree),
        gap: closest.distance, partA: joint(i, first), partB: joint(j, second),
      });
    }
    const stamp = record ? await surfaceStamp(tick, items) : undefined;
    const result = await exchange({ tick, t, circle, pairs, meshes, checks, stamp });
    if (result?.tick !== tick || result.pairs !== pairs || result.checked !== checks.length ||
        !Array.isArray(result.warnings))
      throw Error("Missing pair in the UFA contact record");
    const warned = new Set();
    for (const { ids } of result.warnings) {
      const pair = ids.length === 1 ? [ids[0], 0] : ids;
      const key = pair.join("/");
      if (warned.has(key) || !checks.some((p) => isDeepStrictEqual(p.ids, pair)))
        throw Error("Unknown contact in moving UFA play");
      warned.add(key);
    }
    if (checks.some((p) => p.three && !warned.has(p.ids.join("/"))))
      throw Error("IPC review skipped a posed intersection");
    previous = all.map(({ id, positions, bounds }) => ({ id, positions, bounds }));
    return result;
  };
}

export async function movingPlay(group, plan, hz, individual, exchange, rim = false) {
  if (rim && (!broadcast.includes(group) || !individual || plan.reception?.id !== 9))
    throw Error("The rim comparison requires the O9 broadcast play");
  const verify = individual && (replayGroups.includes(group) || group === "wider");
  const world = await compareStrides(plan, { hz }, { individual, rim, review: sweepReview(exchange, verify) });
  if (world.decisions.length) throw Error("Unexpected autonomous decision");
  const usual = await rehearse(plan, { hz });
  const limit = Math.min(usual.history.length, world.history.length) - 1;
  for (let i = 0; i < limit; i++) {
    if (!isDeepStrictEqual(usual.history[i], world.history[i]))
      throw Error("The contact comparison changed a pre-contact state at tick " + i);
  }
  const { track, check } = comparison(plan, runIns.has(group) ? "opening" : group);
  const score = wholeScore(plan, check, track, world, hz);
  return {
    summary: { group, variant: world.trial, ...score.summary, identicalTicks: limit,
      usualStop: usual.history.at(-1).t,
      ...(rim && { capsuleAt: world.capsules[0]?.t, capsules: world.capsules.length }) },
    players: rosterErrors(world, score),
    clock: score.ticks.map(({ errors, ...row }) => row),
  };
}

if (import.meta.main) {
  const [group, clip, number, rate, variant] = process.argv.slice(2);
  if (!["opening", ...runIns.keys(), "facing", "chase", "registered", "whole"].includes(group) ||
      !["circles", "surface", "rim"].includes(variant))
    throw Error("Unknown contact trial");
  const name = group === "whole" ? "whole-play" : runIns.has(group) ? "coverage" : group;
  const items = JSON.parse(readFileSync("examples/" + name + ".json", "utf8"));
  const source = items.find((p) => p.clip === +clip && p.number === +number);
  if (!source) throw Error("Missing UFA play for contact trial");
  const plan = replayGroups.includes(group) ? surfacePlan(group) :
    runIns.has(group) ? markingStart(source, runIns.get(group)) : source;
  const input = createInterface({ input: process.stdin });
  const responses = input[Symbol.asyncIterator]();
  async function exchange(step) {
    if (!process.stdout.write(JSON.stringify(step) + "\n")) await once(process.stdout, "drain");
    const { done, value } = await responses.next();
    if (done) throw Error("Missing IPC verdict");
    return JSON.parse(value);
  }
  try {
    const outcome = await movingPlay(group, plan, +rate, variant !== "circles", exchange, variant === "rim");
    console.log(JSON.stringify(outcome));
  } finally {
    input.close();
  }
}
