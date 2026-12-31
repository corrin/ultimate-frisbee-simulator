import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { isDeepStrictEqual } from "node:util";
import { Matrix4 } from "three";
import { approaches, checks, broadcast, pincers, surfacePlan } from "./sweep-records.js";
import { handFaces } from "./catch-hands.js";
import { mainJoint } from "./check-airborne-contact.js";
import { comparison, rosterErrors } from "./check-whole.js";
import { contactWindow, surfaceStamp } from "./reviewed-strides.js";
import { bodyOverlap } from "./disc-eyes.js";
import { compareStrides, referencePass } from "./rehearse.js";
import { markingStart } from "./marking.js";
import { wholeScore } from "./whole-score.js";

const field = new Matrix4();
const replayGroups = [...checks, ...approaches];
const runIns = new Map([["coverage", 0], ["wider", 0.01], ["narrower", -0.01], ["pace", 0.01], ["jump", 0.01], ["sky", 0.01],
  ...[...broadcast, ...approaches].map((name) => [name, 0.01])]);

// The rim can clear the athlete even as the two hands pass through
// each other. IPC treats the left and right hand as separate patches.
export function catchPatches(mesh) {
  return handFaces(mesh).map(({ hand }) => {
    const index = Array.from(hand.index.array);
    const vertices = Array.from(new Set(index)).sort((a, b) => a - b);
    const order = new Map(vertices.map((v, i) => [v, i]));
    return { faces: index.map((i) => order.get(i)), vertices };
  });
}

export function receivingPalms(hands, xyz) {
  return hands.map(({ vertices }) => {
    const coords = new Float32Array(vertices.length * 3);
    vertices.forEach((i, j) => coords.set(xyz.subarray(i * 3, i * 3 + 3), j * 3));
    return Buffer.from(coords.buffer).toString("base64");
  });
}

// The other fourteen participants are numbered 1 to 14. Zero is the
// flying plate and can never be credited with possession.
export function sweepReview(exchange, record = false, station = false, watchHands = station) {
  const sent = new Set();
  let previous, hands;
  return async ({ roster, bodies, disc, tick, t, circle }) => {
    const { swept: all, pairs: candidates, items } = contactWindow(roster, bodies, disc, tick, previous, station);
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
    const stamp = record ? await surfaceStamp(tick, items, station) : undefined;
    const packet = { tick, t, circle, pairs, meshes, checks, stamp };
    if (watchHands) {
      const i = all.findIndex(({ id }) => id === 9);
      if (i < 0 || bodies[i].id !== 9) throw Error("Missing O9's hands");
      hands ??= catchPatches(roster[i].rig.skinnedMesh);
      const xyz = all[i].tree.geometry.attributes.position.array;
      packet.palms = {
        faces: tick ? undefined : hands.map((h) => h.faces),
        positions: receivingPalms(hands, xyz),
      };
    }
    const result = await exchange(packet);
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
  if (rim && (![...broadcast, ...approaches].includes(group) || !individual || plan.reception?.id !== 9))
    throw Error("The rim comparison requires the O9 broadcast play");
  const verify = individual && (replayGroups.includes(group) || group === "wider");
  const review = sweepReview(exchange, verify, false, rim && pincers.includes(group));
  const world = await compareStrides(plan, { hz }, { individual, rim, review });
  if (world.decisions.length) throw Error("Unexpected autonomous decision");
  if (pincers.includes(group) && world.turnFault)
    throw Error("Unresolved O12 joint turn " + JSON.stringify(world.turnFault));
  if (pincers.includes(group) && world.supportFault)
    throw Error("Unresolved O12 plant " + JSON.stringify(world.supportFault));
  const usual = await referencePass(plan, { hz });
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

export async function withIPC(run) {
  const input = createInterface({ input: process.stdin });
  const responses = input[Symbol.asyncIterator]();
  async function exchange(step) {
    if (!process.stdout.write(JSON.stringify(step) + "\n")) await once(process.stdout, "drain");
    const { done, value } = await responses.next();
    if (done) throw Error("Missing IPC verdict");
    return JSON.parse(value);
  }
  try {
    const outcome = await run(exchange);
    console.log(JSON.stringify(outcome));
  } finally {
    input.close();
  }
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
  await withIPC((exchange) => movingPlay(group, plan, +rate, variant !== "circles", exchange, variant === "rim"));
}
