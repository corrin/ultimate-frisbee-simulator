import { Box3, BufferGeometry, Matrix4, Quaternion, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { plateGeometry } from "./disc-volume.js";

const field = new Matrix4();
const fingers = /^(?:thumb|index|middle|ring|pinky|hand)\d*_([LR])$/;

// Use only triangles wholly on one hand or its fingers. Exclude wrist
// seams, whose skin weights also carry the forearm.
export function handFaces(mesh) {
  const { geometry, skeleton } = mesh;
  const { skinIndex, skinWeight } = geometry.attributes;
  const bones = skeleton.bones.map((bone) => fingers.exec(bone.name)?.[1]);
  const parts = ["L", "R"].map((side) => {
    const hand = new BufferGeometry();
    const indices = [], labels = [];
    for (let i = 0; i < geometry.index.count; i += 3) {
      const tri = [0, 1, 2].map((k) => geometry.index.getX(i + k));
      let inside = true, strength = 0, label;
      for (const v of tri) for (let j = 0; j < 4; j++) {
        const w = skinWeight.getComponent(v, j);
        if (!w) continue;
        const joint = skinIndex.getComponent(v, j);
        if (bones[joint] !== side) inside = false;
        if (w > strength) {
          strength = w;
          label = skeleton.bones[joint].name;
        }
      }
      if (inside && label) {
        indices.push(...tri);
        labels.push(label);
      }
    }
    if (!labels.length) throw Error("Missing fingers in the reception check");
    hand.setIndex(indices);
    return { hand, labels };
  });
  return parts;
}

function receivingSkin(mesh, parts = handFaces(mesh)) {
  return (skin) => {
    for (const { hand } of parts) {
      hand.setAttribute("position", skin.attributes.position);
      if (hand.boundsTree) hand.boundsTree.refit();
      else hand.boundsTree = new MeshBVH(hand, { indirect: true });
      hand.boundingBox = hand.boundsTree.getBoundingBox(new Box3());
    }
    return parts;
  };
}

// The same world-space plate and hand triangles as the contact review.
// The second hand may still be clear when the first finger meets the disc.
export function discToHands(mesh) {
  const update = receivingSkin(mesh);
  const disc = plateGeometry.clone();
  const pose = new Matrix4();
  return (skin, { rim, disc: centre }) => {
    pose.makeRotationFromQuaternion(new Quaternion().fromArray(rim)).setPosition(new Vector3(...centre));
    disc.attributes.position.copy(plateGeometry.attributes.position).applyMatrix4(pose);
    disc.computeBoundingBox();
    if (disc.boundsTree) disc.boundsTree.refit();
    else disc.boundsTree = new MeshBVH(disc, { indirect: true });
    return update(skin).map(({ hand }) => hand.boundsTree.closestPointToGeometry(disc, field).distance);
  };
}

export function opposingHands(mesh) {
  const parts = handFaces(mesh);
  const update = receivingSkin(mesh, parts);
  const hands = parts.map(({ hand }) => ({
    indices: new Set(hand.index.array),
    box: new Box3(),
  }));
  const vertex = new Vector3();
  // Use the same hand vertices, world coordinates and Float32 precision
  // as StaticGeometryGenerator. Distant hands need no full jersey mesh.
  function separated() {
    for (const { indices, box } of hands) {
      box.makeEmpty();
      for (const i of indices) {
        mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
        box.expandByPoint(vertex.set(Math.fround(vertex.x), Math.fround(vertex.y), Math.fround(vertex.z)));
      }
    }
    return !hands[0].box.intersectsBox(hands[1].box);
  }
  return (skin, measure = false, screen = "bounds") => {
    const apart = typeof skin === "function" && !measure && screen !== "full" && separated();
    if (apart && screen === "bounds") return {};
    const [a, b] = update(typeof skin === "function" ? skin() : skin);
    const left = a.hand.boundsTree, right = b.hand.boundsTree;
    let hit;
    if (a.hand.boundingBox.intersectsBox(b.hand.boundingBox))
      left.bvhcast(right, field, {
        intersectsTriangles(p, q, i, j) {
          if (!p.intersectsTriangle(q)) return false;
          hit = { left: a.labels[i], right: b.labels[j], faceL: i, faceR: j };
          return true;
        },
      });
    if (apart && hit) throw Error("Hand screen missed a crossing");
    const gap = measure ? left.closestPointToGeometry(b.hand, field).distance : undefined;
    if (measure && (gap === 0) !== !!hit) throw Error("The catch hand checks disagree");
    return { hit, gap };
  };
}
