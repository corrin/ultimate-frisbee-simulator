import {
  DoubleSide,
  Line3,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  Vector2,
  Vector3,
} from "three";
import { Capsule } from "three/addons/math/Capsule.js";
import { MeshBVH, StaticGeometryGenerator } from "three-mesh-bvh";
import {
  DISC,
  renderQuaternion,
  discNormal,
} from "../upstream/disc/src/sim/DiscPhysics.ts";

import { pixels, verticalFov } from "./pass-camera.js";
import { plateGeometry } from "./disc-volume.js";
const up = new Vector3(0, 1, 0);
const faceForward = new Quaternion().setFromAxisAngle(up, Math.PI);
const field = new Matrix4();

// Both athletes' triangles are already posed in field coordinates.
export function bodyOverlap(first, second) {
  return first.bvhcast(second, field, {
    intersectsTriangles: (a, b) => a.intersectsTriangle(b),
  });
}

// The visible disc cylinder can intersect a sleeve, torso or arm.
// Mesh overlap cannot tell us whether the player controls the disc.
export function intersectsPlate(tree, state) {
  const rotation = renderQuaternion(state, new Quaternion());
  const pose = new Matrix4()
    .makeRotationFromQuaternion(rotation)
    .setPosition(state.pos);
  return tree.intersectsGeometry(plateGeometry, pose);
}
const white = new MeshBasicMaterial({ color: 0xffffff, side: DoubleSide });

// A gaze sample uses the same pose as the disc-contact review. Skinning
// has to finish before testing a new sightline, even in a headless run.
export function athleteSurface(mesh) {
  const baker = new StaticGeometryGenerator(mesh);
  baker.attributes = ["position"];
  baker.useGroups = false;
  let geometry, tree, updated;
  return (tick) => {
    if (tree && tick === updated) return tree;
    mesh.skeleton?.update();
    geometry = baker.generate(geometry);
    if (!geometry.attributes.position.count) throw Error("No player surface");
    if (tree) {
      tree.refit();
      // closestPointToGeometry prunes against the other skin's geometry
      // box. A BVH refit alone leaves that box at the opening pose.
      geometry.computeBoundingBox();
    } else tree = new MeshBVH(geometry, { indirect: true });
    updated = tick;
    return tree;
  };
}

// Keep the entire disc inside the swept volume, including its edge.
// An intersection is a reason to review, never proof of possession.
export function discSweep(from, to) {
  return new Capsule(from, to, Math.hypot(DISC.radius, DISC.halfHeight));
}

export function possibleTouch(tree, from, to) {
  const volume = discSweep(from, to);
  const path = new Line3(from, to);
  return tree.shapecast({
    intersectsBounds: (box) => volume.intersectsBox(box),
    intersectsTriangle: (tri) =>
      tri.closestPointToSegment(path) <= volume.radius,
  });
}

export function fieldOfView(rig) {
  const camera = new PerspectiveCamera(
    verticalFov,
    pixels.width / pixels.height,
    0.055,
    150,
  );
  const left = rig.root.getObjectByName("eye_L"),
    right = rig.root.getObjectByName("eye_R");
  if (!left || !right) throw Error("Missing player eyes");
  left
    .getWorldPosition(camera.position)
    .lerp(right.getWorldPosition(new Vector3()), 0.5);
  left
    .getWorldQuaternion(camera.quaternion)
    .slerp(right.getWorldQuaternion(new Quaternion()), 0.5)
    .multiply(faceForward);
  camera.updateMatrixWorld();
  return camera;
}

// Treat the disc as identified only when the centre and both sides of a
// diameter are on screen and unobscured. Depth stays outside the observation.
export function seePass(camera, state, screens, tick) {
  const { width, height } = pixels;
  const centre = state.pos;
  const rim = discNormal(state).cross(centre.clone().sub(camera.position));
  if (!rim.lengthSq()) rim.setFromMatrixColumn(camera.matrixWorld, 0);
  rim.normalize().multiplyScalar(DISC.radius * 0.95);
  const plate = new Mesh(plateGeometry, white);
  plate.position.copy(centre);
  renderQuaternion(state, plate.quaternion);
  plate.updateMatrixWorld();
  const ray = new Raycaster();
  function visiblePixel(target) {
    const p = target.clone().project(camera);
    if (!(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) < 1)) return;
    const x = Math.floor(((1 + p.x) * width) / 2),
      y = Math.floor(((1 - p.y) * height) / 2);
    ray.setFromCamera(
      new Vector2(((x + 0.5) * 2) / width - 1, 1 - ((y + 0.5) * 2) / height),
      camera,
    );
    ray.near = camera.near;
    ray.far = camera.far;
    const hit = ray.intersectObject(plate, false)[0];
    if (
      !hit ||
      screens.some(
        ({ bounds, surface }) =>
          (!bounds || ray.ray.intersectsBox(bounds)) &&
          surface(tick).raycastFirst(
            ray.ray,
            DoubleSide,
            ray.near,
            hit.distance,
          ),
      )
    )
      return;
    return new Vector2(x, y);
  }
  const point = visiblePixel(centre);
  if (!point) return { disc: null };
  const a = visiblePixel(centre.clone().sub(rim)),
    b = visiblePixel(centre.clone().add(rim));
  if (!a || !b || a.equals(b)) return { disc: null };
  // Compare angular width so looking towards the sideline does not
  // make a distant pass look close at the edge of the image.
  function bearing({ x, y }) {
    return new Vector3(
      ((x + 0.5) * 2) / width - 1,
      1 - ((y + 0.5) * 2) / height,
      0,
    ).applyMatrix4(camera.projectionMatrixInverse);
  }
  const span = Math.round(1000 * bearing(a).angleTo(bearing(b)));
  return span > 0 ? { disc: { x: point.x, y: point.y, span } } : { disc: null };
}

// A look or reach refers to pixels in the earlier view. Conversion uses
// the eye orientation at exposure. No later disc location enters the aim.
export function sightedAim(camera, { x, y, span }) {
  const { width, height } = pixels;
  const ray = new Raycaster();
  ray.setFromCamera(
    new Vector2(((x + 0.5) * 2) / width - 1, 1 - ((y + 0.5) * 2) / height),
    camera,
  );
  return ray.ray.at(
    (DISC.radius * 0.95) / Math.tan(span / 2000),
    new Vector3(),
  );
}
