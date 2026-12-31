import { BufferGeometry, Matrix4, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { autoType, csvParse, maxIndex } from "d3";
import { readFileSync } from "node:fs";
import { once } from "node:events";
import checks from "../examples/airborne-checks.json" with { type: "json" };
import { renderQuaternion } from "../upstream/disc/src/sim/DiscPhysics.ts";
import starts from "../examples/airborne-openings.json" with { type: "json" };
import { passage } from "./recording.js";
import { openPass, readPass } from "./read-pass.js";
import { airborneRequest } from "./airborne.js";
import { plateGeometry } from "./disc-volume.js";

function surface(body) {
  const skin = new BufferGeometry();
  skin.setIndex(body.index);
  skin.setAttribute("position", body.position);
  return skin;
}

// Report the largest skin weight on each intersecting triangle as a label
// for review. The hand and wrist have several overlapping segments.
export function mainJoint(body, face) {
  const vertices = [0, 1, 2].map((i) => body.index.getX(3 * face + i));
  const weights = body.joints.map(() => 0);
  const { skinIndex, skinWeight } = body.skin;
  for (const v of vertices)
    for (let j = 0; j < 4; j++)
      weights[skinIndex.getComponent(v, j)] += skinWeight.getComponent(v, j);
  return body.joints[maxIndex(weights)];
}

function approach({ clip, frame }) {
  return airborneRequest(
    passage({ source: "2_" + clip, start: frame - 2, end: frame }),
  );
}

async function review(start, ids, flight, hz, duration, policy = "left") {
  const world = openPass(approach(start), start.fits[flight].disc);
  const result = await readPass(world, {
    policy,
    duration,
    dt: 1 / hz,
    inspectSurfaces: ids,
  });
  return surfaceReview(result, start, ids, flight, hz, policy);
}

export function surfaceReview(result, start, ids, flight, hz, policy) {
  const pair = ids.length === 2;
  const { clip, pass, frame } = start;
  const clock = [];
  const [a, b] = result.surfaces[0].bodies;
  const left = surface(a);
  const right = pair ? surface(b) : plateGeometry.clone();
  const plate = pair ? null : plateGeometry.attributes.position;
  const bodies = new Matrix4();
  for (const [tick, pose] of result.surfaces.entries()) {
    const [player, marker] = pose.bodies;
    const f = result.history[tick];
    left.setAttribute("position", player.position);
    if (pair) right.setAttribute("position", marker.position);
    else {
      bodies
        .makeRotationFromQuaternion(renderQuaternion({ orient: pose.disc }))
        .setPosition(new Vector3().fromArray(f.disc));
      right.setAttribute("position", plate.clone().applyMatrix4(bodies));
    }
    for (const g of [left, right]) {
      if (g.boundsTree) g.boundsTree.refit();
      else g.boundsTree = new MeshBVH(g, { indirect: true });
      g.computeBoundingBox();
    }
    const identity = new Matrix4();
    const closest = left.boundsTree.closestPointToGeometry(right, identity);
    const intersect = left.boundsTree.intersectsGeometry(right, identity);
    const first = new Set(),
      second = new Set();
    if (intersect) {
      // bvhcast supplies geometry triangle indices even with indirect trees.
      left.boundsTree.bvhcast(right.boundsTree, identity, {
        intersectsTriangles(a, b, i, j) {
          if (a.intersectsTriangle(b)) {
            first.add(i);
            second.add(j);
          }
          return false;
        },
      });
      if (!first.size) throw Error("The simultaneous surface checks disagree");
    }
    const labels = (body, faces) =>
      [...new Set([...faces].map((i) => mainJoint(body, i)))].sort().join(" ");
    const [runner, other] = ids.map((id) => f.players.find((p) => p.id === id));
    const gap = pair
      ? Math.hypot(runner.x - other.x, runner.y - other.y) - a.radius - b.radius
      : null;
    clock.push({
      t: pose.t,
      gap,
      intersect,
      distance: closest.distance,
      faces: first.size,
      joint: labels(player, first),
      other: pair ? labels(marker, second) : "",
      positions: [left, right].map((g) =>
        Buffer.from(g.attributes.position.array.buffer).toString("base64"),
      ),
    });
  }
  return {
    clip,
    pass,
    frame,
    ids,
    flight,
    hz,
    policy,
    contact: result.contact?.ids,
    touch: result.touch?.ids,
    ground: result.ground,
    reach: result.decisions.filter((d) => d.id === ids[0] && d.action.reach)
      .length,
    sights: result.decisions.filter((d) => d.id === ids[0] && d.visual.disc)
      .length,
    faces: [left, right].map((g) => Array.from(g.index.array)),
    clock,
  };
}

async function moving() {
  const cases = csvParse(
    readFileSync("reports/airborne-slices.csv", "utf8"),
    autoType,
  );
  for (const r of cases) {
    if (!(r.stopped > 0) || !["touch review", "contact"].includes(r.status))
      continue;
    const match = (s) => s.clip === r.clip && s.pass === r.pass;
    const start = starts.find((s) => match(s) && s.frame === r.frame);
    const ids = String(r.contact ?? r.touched)
      .split(" ")
      .map(Number);
    const duration = (checks.find(match).tag - start.frame) / 10;
    const trial = await review(start, ids, r.flight, r.hz, duration, r.policy);
    const flagged = r.status === "contact" ? trial.contact : trial.touch;
    if (
      flagged?.join(" ") !== ids.join(" ") ||
      trial.clock.at(-1).t !== r.stopped
    )
      throw Error("Different participants or stop in airborne review");
    if (!process.stdout.write(JSON.stringify(trial) + "\n"))
      await once(process.stdout, "drain");
  }
}

async function scripted(group) {
  const { referencePass } = await import("./rehearse.js");
  const filename = group === "whole" ? "whole-play" : group;
  const plans = JSON.parse(readFileSync("examples/" + filename + ".json", "utf8"));
  for (const plan of plans) for (const hz of [120, 240]) {
    const { clip, number: pass } = plan;
    const seen = await referencePass(plan, { hz });
    const stop = seen.contact ?? seen.touch;
    if (!stop) continue;
    const pair = stop.ids;
    const run = await referencePass(plan, { hz, inspectSurfaces: pair });
    const flag = seen.touch ? run.touch : run.contact;
    if (flag?.t !== stop.t || flag.ids.join(" ") !== pair.join(" "))
      throw Error("Disputed play did not reproduce");
    const trial = surfaceReview(run, { clip, pass, frame: plan.frame }, pair,
      "single launch", hz, group === "whole" ? "cuts" : group === "cued" ? "cue" : group);
    if (!process.stdout.write(JSON.stringify(trial) + "\n"))
      await once(process.stdout, "drain");
  }
}

async function beforeRelease() {
  const { comparePivots, pivotDuel } = await import("./pivot-duel.js");
  for (const [name, match] of comparePivots()) {
    const ids = [8, 14];
    const key = { clip: match.clip, pass: match.number, frame: match.frame - match.lead };
    for (const { row, run } of await pivotDuel(match, { inspectSurfaces: ids })) {
      const trial = surfaceReview(run, key, ids, "pivot", row.hz, name);
      if (!process.stdout.write(JSON.stringify(trial) + "\n")) await once(process.stdout, "drain");
    }
  }
}

if (import.meta.main && process.argv[2] === "--pivot") {
  await beforeRelease();
} else if (import.meta.main && ["--whole", "--cued", "--registered", "--facing", "--chase", "--opening"].includes(process.argv[2])) {
  await scripted(process.argv[2].slice(2));
} else if (import.meta.main && process.argv[2] === "--moving") {
  await moving();
} else if (import.meta.main) {
  const trial = process.argv.slice(2);
  for (const s of starts) {
    const { clip, pass, frame } = s;
    if (trial.length && [clip, pass, frame].join("-") !== trial[0]) continue;
    const inspect = clip === 5 && pass === 2;
    const ids = inspect ? [6] : clip === 2 ? [3, 5] : [8, 14];
    if (clip === 5 && pass === 4) continue;
    for (const style of inspect ? ["forehand", "backhand"] : ["forehand"]) {
      for (const hz of inspect ? [120, 240] : [120]) {
        const outcome = await review(
          s,
          ids,
          style,
          hz,
          inspect ? (71 - frame) / 10 : 0,
        );
        console.log(JSON.stringify(outcome));
      }
    }
  }
}
