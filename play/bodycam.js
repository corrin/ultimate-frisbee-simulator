import * as T from "three";
import { Rng } from "../upstream/disc/src/sim/Rng.ts";
import { bakeTurf } from "../upstream/disc/src/world/field/TurfTextures.ts";
import { buildBowl } from "../upstream/disc/src/world/stadium/Bowl.ts";
import {
  bowlRows,
  ringSamples,
} from "../upstream/disc/src/world/stadium/Layout.ts";
import { StadiumMaterials } from "../upstream/disc/src/world/stadium/Materials.ts";
import { athlete, bakeLane } from "./athlete.js";
import { fieldOfView } from "./disc-eyes.js";
import { pixels } from "./pass-camera.js";
import { plateGeometry } from "./disc-volume.js";

function stadium(scene) {
  const quality = { tier: "low", anisotropy: 4 };
  const ctx = { rand: new Rng(17), quality };
  const materials = new StadiumMaterials();
  materials.build(ctx);
  const stands = buildBowl(
    ctx,
    materials,
    bowlRows(quality),
    ringSamples(quality),
  ).group;
  const length = 109.73,
    width = 48.77;
  stands.rotation.y = Math.PI / 2;
  stands.position.set(length / 2, 0, width / 2);
  stands.scale.set(width / 37, 1, length / 100);
  scene.add(stands);
  const turf = bakeTurf(256, 4);
  const floor = new T.Mesh(
    new T.PlaneGeometry(136, 76),
    new T.MeshStandardMaterial({ map: turf.albedo, roughness: 1 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(length / 2, 0, width / 2);
  turf.albedo.repeat.set(136, 76);
  floor.receiveShadow = true;
  scene.add(floor);
  function strip(x, z, w, h, color, opacity = 1) {
    const m = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
      }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.005, z);
    scene.add(m);
  }
  for (let x = 0; x < length; x += 9.144)
    strip(x + 2.286, width / 2, 4.572, width, 0xffffff, 0.045);
  for (let z of [0, width]) strip(length / 2, z, length, 0.11, 0xffffff);
  for (let x of [0, 18.288, length - 18.288, length]) {
    strip(x, width / 2, 0.11, width, 0xffffff);
    for (let z of [0, width]) {
      const cone = new T.Mesh(
        new T.ConeGeometry(0.15, 0.38, 16),
        new T.MeshStandardMaterial({ color: 0xff531b }),
      );
      cone.position.set(x, 0.19, z);
      scene.add(cone);
    }
  }
  const sun = new T.DirectionalLight(0xfff0d4, 2.25);
  sun.position.set(25, 35, 5);
  sun.target.position.set(46, 0, 21);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -25,
    right: 25,
    top: 21,
    bottom: -21,
    near: 1,
    far: 85,
  });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.018;
  scene.add(sun, sun.target, new T.HemisphereLight(0xe2f4ff, 0xffebcb, 1.75));
  scene.background = new T.Color(0x9ccff1);
  scene.fog = new T.FogExp2(0xd9edfa, 0.011);
  return { sun, stands };
}

function poseRunner(rig, f, g = f, mix = 0) {
  const q = new T.Quaternion();
  rig.root.position.lerpVectors(f.pos, g.pos, mix);
  rig.root.quaternion.slerpQuaternions(f.rotation, g.rotation, mix);
  rig.bones.pelvis.position.lerpVectors(f.hip, g.hip, mix);
  rig.skeleton.bones.forEach((bone, i) =>
    bone.quaternion
      .fromArray(f.rotations, i * 4)
      .slerp(q.fromArray(g.rotations, i * 4), mix),
  );
}

// The broadcast view uses the opening line of play so the camera stays on
// one side even as the disc passes the runner. It feeds only the replay.
export function sideline(result, tick, id) {
  const marker = result.contact?.ids.includes(id)
    ? result.contact.ids.find((p) => p !== id)
    : undefined;
  const runner = (f, key) => {
    const p = f.players.find((p) => p.id === key);
    return new T.Vector3(p.x, 1, p.y);
  };
  const other = (f) =>
    marker == null ? new T.Vector3().fromArray(f.disc) : runner(f, marker);
  const first = result.history[0];
  const axis = other(first).sub(runner(first, id));
  const side = new T.Vector3(-axis.z, 0, axis.x);
  if (!side.lengthSq()) side.z = 1;
  const frame = result.history[tick];
  const player = runner(frame, id);
  const target = other(frame);
  const midpoint = player.clone().lerp(target, 0.5);
  const camera = new T.PerspectiveCamera(
    33,
    pixels.width / pixels.height,
    0.05,
    180,
  );
  const range = Math.max(5.3, 3.2 + 1.04 * player.distanceTo(target));
  camera.position.copy(midpoint).addScaledVector(side.normalize(), range);
  camera.position.y += range * 0.26;
  camera.lookAt(midpoint);
  return camera;
}

export function passViewer(canvas, width = pixels.width, shadows = true) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(width, (width * pixels.height) / pixels.width, false);
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  const { sun, stands } = stadium(scene);
  if (shadows) {
    renderer.shadowMap.enabled = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {
      left: -17,
      right: 17,
      top: 17,
      bottom: -17,
    });
    sun.shadow.camera.updateProjectionMatrix();
  }
  // UFATrack numbers can switch teams and heights between clips.
  const rosters = new Map();
  const plate = new T.Mesh(
    plateGeometry,
    new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0x666666 }),
  );
  scene.add(plate);
  plate.castShadow = true;
  return (result, tick, id, spectator, sunlight) => {
    const key = JSON.stringify(result.lineup);
    if (!rosters.has(key)) {
      const group = new T.Group();
      const players = new Map(
        result.lineup.map((p) => [p.id, athlete(group, p).rig]),
      );
      scene.add(group);
      rosters.set(key, { group, players });
    }
    for (const [k, team] of rosters) team.group.visible = k === key;
    const { players } = rosters.get(key);
    for (const [key, rig] of players)
      poseRunner(rig, result.poses[tick].get(key));
    const frame = result.history[tick];
    plate.position.fromArray(frame.disc);
    plate.quaternion.fromArray(frame.rim);
    const camera = spectator ?? fieldOfView(players.get(id));
    // The UFA camera sits outside the game stadium on a field with open sidelines.
    stands.visible = !sunlight;
    scene.fog.density = sunlight ? 0.002 : 0.011;
    if (shadows) {
      const p = frame.players.find((p) => p.id === id);
      sun.target.position.set(p.x, 0, p.y);
      if (sunlight) {
        // The fitted shadow displacement is in field metres per metre of height.
        sun.position
          .set(-sunlight[0], 1, -sunlight[1])
          .setLength(43)
          .add(sun.target.position);
      } else sun.position.set(p.x - 21, 35, p.y - 16);
    }
    renderer.render(scene, camera);
    return camera;
  };
}

export function bodycam(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
  });

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(68, 1, 0.055, 190);
  stadium(scene);
  const disc = new T.Mesh(
    plateGeometry,
    new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0x555555 }),
  );
  scene.add(disc);
  const actors = new Map(),
    cache = new WeakMap();
  const up = new T.Vector3(0, 1, 0);
  function draw(
    result,
    initial,
    scenario,
    engine,
    t,
    id,
    view,
    yaw,
    pitch,
    filming = false,
  ) {
    const side = view === "side";
    const feet = view === "feet";
    if (!cache.has(result))
      cache.set(result, bakeLane(scene, actors, initial, scenario, engine));
    const frames = cache.get(result);
    const time = Math.min(t * 60, frames.length - 1);
    const a = frames[Math.floor(time)],
      b = frames[Math.ceil(time)],
      mix = time % 1;
    for (const [key, { rig }] of actors) {
      const f = a.people.get(key),
        g = b.people.get(key);
      poseRunner(rig, f, g, mix);
      rig.root.visible = key !== id || feet || side;
    }
    disc.visible = a.visible;
    disc.position.lerpVectors(a.pos, b.pos, a.held !== b.held ? 0 : mix);
    disc.quaternion.setFromUnitVectors(up, a.normal);
    const { rig, eyes } = actors.get(id);
    eyes[0].getWorldPosition(camera.position);
    camera.position.lerp(eyes[1].getWorldPosition(new T.Vector3()), 0.5);
    const target = disc.position.clone().sub(camera.position);
    const tracking = view === "disc" && id !== scenario.pass.id;
    const forward = rig.root.getWorldDirection(new T.Vector3());
    const heading = tracking
      ? Math.atan2(-target.x, -target.z)
      : Math.atan2(-forward.x, -forward.z);
    if (feet) camera.position.addScaledVector(forward, 0.27);
    camera.near = feet ? 0.19 : 0.055;
    const look = feet
      ? -1.44
      : tracking
        ? Math.atan2(target.y, Math.hypot(target.x, target.z))
        : -0.12;
    camera.rotation.set(
      T.MathUtils.clamp(look + pitch, -1.45, 1.45),
      heading + yaw,
      0,
      "YXZ",
    );
    if (side) {
      const centre = rig.root.position.clone();
      centre.y += 1;
      camera.position
        .setFromSphericalCoords(
          2.3,
          T.MathUtils.clamp(Math.PI / 2 - pitch, 0.1, Math.PI * 0.65),
          Math.atan2(forward.x, forward.z) + Math.PI / 2 + yaw,
        )
        .add(centre);
      camera.lookAt(centre);
    }
    const w = filming ? 960 : canvas.clientWidth,
      h = filming ? 540 : canvas.clientHeight;
    const ratio = filming ? 1 : Math.min(devicePixelRatio, 1.5);
    if (!w || !h) return a.people.get(id);
    if (
      renderer.getPixelRatio() !== ratio ||
      !renderer.getSize(new T.Vector2()).equals(new T.Vector2(w, h))
    )
      renderer.setDrawingBufferSize(w, h, ratio);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    return a.people.get(id);
  }
  return draw;
}
