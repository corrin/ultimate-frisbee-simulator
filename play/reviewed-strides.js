import { Box3, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { renderQuaternion } from "../upstream/disc/src/sim/DiscPhysics.ts";
import { plateGeometry } from "./disc-volume.js";
import { opposingHands } from "./catch-hands.js";
import { compareStrides } from "./rehearse.js";

export function plateAt(disc) {
  const plate = plateGeometry.clone().applyQuaternion(renderQuaternion(disc));
  return plate.translate(...disc.pos.toArray());
}

// End boxes enclose the straight vertex segments sent to IPC. Use the
// identical pair list for the independent replay of a stored verdict.
export function contactWindow(roster, bodies, disc, tick, previous, station = false) {
  if (bodies.length !== (station ? 1 : 14) || roster.length !== bodies.length) throw Error("Incomplete moving lineup");
  const entries = bodies.map((p, i) => [p.id, roster[i].surface(tick)]);
  entries.push([0, new MeshBVH(plateAt(disc), { indirect: true })]);
  const swept = entries.map(([id, tree], i) => {
    if (id !== (station ? [9, 0][i] : (i + 1) % 15) || (previous && previous[i].id !== id))
      throw Error("Inconsistent moving roster");
    const bounds = tree.getBoundingBox(new Box3());
    const box = bounds.clone();
    if (previous) box.union(previous[i].bounds);
    return { id, tree, bounds, box };
  });
  const pairs = [];
  for (const [i, a] of swept.entries()) for (let j = i + 1; j < swept.length; j++) {
    if (a.box.intersectsBox(swept[j].box)) pairs.push([i, j]);
  }
  return { swept, pairs, items: entries.map(([id, tree]) => [id, tree.geometry]) };
}

// An offline contact verdict applies to just one sequence of moving meshes.
// Include the topology and the world-space coordinates sent to IPC.
export async function surfaceStamp(tick, items, station = false) {
  if (items.length !== (station ? 2 : 15) ||
      items.some(([id], i) => id !== (station ? [9, 0][i] : (i + 1) % 15)))
    throw Error("Incomplete O12 surface record");
  const bytes = [];
  for (const [id, geometry] of items) {
    const xyz = geometry.attributes.position.array, faces = geometry.index.array;
    bytes.push(new Uint32Array([tick, id, xyz.length, faces.length]), xyz, faces);
  }
  const digest = await crypto.subtle.digest("SHA-256", await new Blob(bytes).arrayBuffer());
  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}

export async function reviewedStrides(plan, { hz, progress, inspectStance }, record) {
  if (!record?.length || record.length > 1 + hz * plan.orders[0].cuts.length / plan.orders[0].hz)
    throw Error("Missing surface record for this clock");
  const rim = record[0].rim ?? false;
  if (record.some((s) => (s.rim ?? false) !== rim) || (rim && plan.reception?.id !== 9))
    throw Error("Inconsistent rim review for O9");
  const turf = [], checkHands = [];
  let previous;
  const box = new Box3();
  const world = await compareStrides(plan, {
    hz, bake: true, inspectBody: true, inspectJump: true, progress,
    ...(rim && { inspectSurfaces: [9], finalSurfaceOnly: true }),
  }, {
    individual: true, rim,
    async review({ roster, bodies, tick, disc }) {
      const step = record[tick];
      if (!step) throw Error("Motion beyond the contact review");
      const { swept, pairs, items } = contactWindow(roster, bodies, disc, tick, previous);
      const tested = pairs.map(([i, j]) => [swept[i].id, swept[j].id]);
      if (JSON.stringify(tested) !== JSON.stringify(step.tested))
        throw Error("Player or disc missing from the O12 pair checks");
      previous = swept;
      const stamp = await surfaceStamp(tick, items);
      if (stamp !== step.stamp) throw Error("The player or disc shapes differ from the contact review");
      inspectStance?.(tick, roster, items);
      turf.push(bodies.map(({ id }, i) => {
        checkHands[i] ??= opposingHands(roster[i].rig.skinnedMesh);
        const skin = items[i][1];
        const crossing = checkHands[i](skin).hit ?? null;
        return { id, low: box.setFromBufferAttribute(skin.attributes.position).min.y, crossing };
      }));
      return { tick, pairs: step.pairs, warnings: step.warnings, rim };
    },
  });
  if (world.history.length !== record.length)
    throw Error("Contact clocks disagree");
  const foot = new Vector3(), prior = new Vector3();
  for (const [i, frame] of world.history.entries()) {
    for (const p of turf[i]) {
      const body = frame.landmarks.get(p.id);
      p.ankle = Math.min(body.foot_L[1], body.foot_R[1]);
      const last = world.history[i - 1]?.landmarks.get(p.id);
      for (const side of ["L", "R"]) {
        const joint = "foot_" + side;
        p["step" + side] = last ? foot.fromArray(body[joint]).distanceTo(prior.fromArray(last[joint])) : 0;
        const hand = "hand_" + side;
        p["wrist" + side] = last ? foot.fromArray(body[hand]).distanceTo(prior.fromArray(last[hand])) : 0;
      }
      if (![p.low, p.ankle, p.stepL, p.stepR, p.wristL, p.wristR].every(Number.isFinite))
        throw Error("Missing turf clearance");
    }
  }
  return { ...world, turf };
}
