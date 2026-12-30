import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BoxGeometry,
  DoubleSide,
  Mesh,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  Vector3,
} from "three";
import { Animator } from "../upstream/disc/src/entities/Animator.ts";
import { lineup } from "./disc.js";
import { laneRig } from "./lane-rig.js";
import {
  athleteSurface,
  possibleTouch,
  seePass,
  sightedAim,
} from "./disc-eyes.js";
import { checkLeft, followPass } from "./read-player.js";

const plate = (x, y, z) => ({
  pos: new Vector3(x, y, z),
  orient: new Quaternion(),
});
const eye = () => {
  const camera = new PerspectiveCamera(90, 16 / 9, 0.055, 150);
  camera.position.set(0, 1.6, 0);
  camera.updateMatrixWorld();
  return camera;
};
test("a moving screen carries its geometry bounds to the next disc sightline", () => {
  const screen = new Mesh(new BoxGeometry(0.6, 1.8, 0.35));
  const surface = athleteSurface(screen);
  screen.position.set(2, 0.9, -3);
  screen.updateMatrixWorld();
  const mesh = surface(0).geometry;
  assert.ok(mesh.boundingBox.containsPoint(screen.position));
  screen.position.x = -1;
  screen.updateMatrixWorld();
  assert.equal(surface(1).geometry, mesh);
  assert.ok(mesh.boundingBox.containsPoint(screen.position));
  assert.ok(!mesh.boundingBox.containsPoint(new Vector3(2, 0.9, -3)));
});

test("a disc in front, behind or masked by a defender yields only the visible pixels", () => {
  const camera = eye();
  const screen = new Mesh(new BoxGeometry(0.65, 1, 0.25));
  const surface = athleteSurface(screen);
  screen.position.set(0, 1.6, -2);
  screen.updateMatrixWorld();
  const screens = [{ surface }];
  const a = plate(0, 1.6, -4),
    b = plate(0.18, 1.7, -7);
  assert.deepEqual(seePass(camera, a, screens, 0), { disc: null });
  assert.deepEqual(seePass(camera, b, screens, 0), { disc: null });
  assert.deepEqual(seePass(camera, plate(0, 1.6, 3), []), { disc: null });
  assert.deepEqual(seePass(camera, plate(12, 1.6, -3), []), { disc: null });
  const close = seePass(camera, plate(0, 1.6, -1.5), screens, 0);
  assert.deepEqual(Object.keys(close), ["disc"]);
  assert.deepEqual(Object.keys(close.disc), ["x", "y", "span"]);
  assert.ok(Object.values(close.disc).every(Number.isInteger));
  screen.position.x = 1.5;
  screen.updateMatrixWorld();
  assert.notDeepEqual(
    seePass(camera, a, screens, 1),
    seePass(camera, b, screens, 1),
  );
  assert.deepEqual(seePass(camera, a, screens, 1), seePass(camera, a, []));
});

test("a screen over one edge prevents a range estimate even if the centre is clear", () => {
  const camera = eye();
  const screen = new Mesh(new BoxGeometry(0.05, 0.8, 0.05));
  screen.position.set(0.063, 1.6, -2);
  screen.updateMatrixWorld();
  const shot = plate(0, 1.6, -4);
  assert.ok(seePass(camera, shot, []).disc);
  assert.equal(
    seePass(camera, shot, [{ surface: athleteSurface(screen) }], 0).disc,
    null,
  );
});

test("the apparent angle of a sideline throw survives perspective near the edge", () => {
  const camera = eye();
  for (const x of [-8, 0, 8]) {
    const shot = plate(x, 1.6, -5);
    const view = seePass(camera, shot, []);
    assert.ok(view.disc);
    assert.ok(sightedAim(camera, view.disc).distanceTo(shot.pos) < 0.7);
  }
});

test("a raised arm hides a pass without touching it on the animated player mesh", () => {
  let p;
  lineup(
    { players: [{ id: 9, team: 1, x: 0, y: 0, facing: 0 }] },
    true,
    (_, bodies) => {
      p = bodies[0];
    },
  ).present(0);
  const rig = laneRig(p),
    anim = new Animator({ detail: 0.65 });
  anim.add(rig, p, { id: 9 });
  const mesh = rig.skinnedMesh;
  const surface = athleteSurface(mesh);
  const camera = eye();
  const goal = new Vector3(-0.5, 2.32, 0.27);
  const shot = plate(-0.48, 2, -1.85);
  camera.position.set(-0.48, 2, 3.15);
  camera.updateMatrixWorld();
  for (let i = 0; i <= 20; i++) {
    if (i === 1) anim.get(9).reachFor(goal);
    anim.update(1 / 120);
    rig.root.updateMatrixWorld(true);
    if (i % 10) continue;
    const tree = surface(i);
    const view = seePass(camera, shot, [{ surface }], i);
    assert.equal(!!view.disc, i === 0);
    assert.ok(!possibleTouch(tree, shot.pos, shot.pos));
    mesh.computeBoundingSphere();
    for (const hand of [rig.bones.hand_R, rig.bones.hand_L]) {
      const pt = hand.getWorldPosition(new Vector3());
      const ray = new Raycaster(
        pt.clone().add(new Vector3(0, 0, 3)),
        new Vector3(0, 0, -1),
      );
      const native = ray.intersectObject(mesh, false)[0];
      const indexed = tree.raycastFirst(ray.ray, DoubleSide);
      assert.ok(Math.abs(native.distance - indexed.distance) < 1e-5);
      assert.ok(possibleTouch(tree, pt, pt));
      assert.ok(
        possibleTouch(
          tree,
          pt.clone().add(new Vector3(0, 0, 0.4)),
          pt.clone().add(new Vector3(0, 0, -0.4)),
        ),
      );
    }
  }
});

test("two players cannot combine sightings and an intervening obstruction breaks a pursuit cue", () => {
  const a = {},
    b = {};
  const exposure = (span) => ({ disc: { x: 410, y: 312, span } });
  followPass(exposure(20), [], a);
  assert.equal(followPass(exposure(35), [], b).move, "continue");
  assert.equal(followPass(exposure(35), [], a).move, "continue");
  assert.equal(followPass(exposure(35), [], a).move, "pursue");
  assert.equal(followPass(exposure(35), [], b).move, "continue");
  followPass({ disc: null }, [], b);
  assert.equal(followPass(exposure(110), [], b).move, "continue");
  assert.equal(followPass(exposure(110), [], a).reach, true);
  assert.equal(checkLeft({ disc: null }, [], b).look, "hold");
  assert.equal(checkLeft({ disc: null }, [], b).look, "left");
});

test("a one-pixel fluctuation cannot trigger a bid for the disc", () => {
  const observation = (span) => ({ disc: { x: 731, y: 95, span } });
  for (const change of [-1, 2, 8]) {
    const memory = {};
    followPass(observation(141), [], memory);
    assert.deepEqual(followPass(observation(141 + change), [], memory), {
      look: "disc",
      move: "continue",
    });
    assert.equal(followPass(observation(151), [], memory).move, "continue");
    assert.equal(followPass(observation(151), [], memory).reach, true);
  }
});

test("D9 needs sustained expansion across either set of forehand images", () => {
  const exposure = (span) => ({ disc: { x: 559, y: 503, span } });
  const views = [
    [131, 131, 130, 135, 136, 132, 133, 138, 141, 148],
    [131, 131, 130, 132, 136, 132, 134, 138, 141, 146],
  ];
  for (const widths of views) {
    const memory = {};
    const actions = widths.map((span) => checkLeft(exposure(span), [], memory));
    assert.ok(actions.slice(0, -1).every((d) => d.move === "continue"));
    assert.equal(actions.at(-1).reach, true);
    assert.equal(checkLeft(exposure(145), [], memory).reach, true);
    assert.equal(checkLeft(exposure(133), [], memory).move, "continue");
    assert.equal(checkLeft(exposure(145), [], memory).move, "continue");
    assert.equal(checkLeft(exposure(146), [], memory).reach, true);
    checkLeft({ disc: null }, [], memory);
    assert.equal(checkLeft(exposure(166), [], memory).move, "continue");
  }
});

test("a visible retreat breaks an approach even at the confirmation image", () => {
  const memory = {};
  const look = (span) =>
    followPass({ disc: { x: 300, y: 221, span } }, [], memory).move;
  assert.deepEqual([100, 180, 154, 151, 162, 163, 156, 153].map(look), [
    "continue",
    "continue",
    "continue",
    "continue",
    "continue",
    "pursue",
    "pursue",
    "continue",
  ]);
});
