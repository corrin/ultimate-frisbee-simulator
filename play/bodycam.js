import * as T from "three";
import {
  buildRig,
  randomBodyParams,
} from "../upstream/disc/src/entities/PlayerRig.ts";
import { Animator } from "../upstream/disc/src/entities/Animator.ts";
import { Rng } from "../upstream/disc/src/sim/Rng.ts";
import { bakeTurf } from "../upstream/disc/src/world/field/TurfTextures.ts";
import { buildBowl } from "../upstream/disc/src/world/stadium/Bowl.ts";
import {
  bowlRows,
  ringSamples,
} from "../upstream/disc/src/world/stadium/Layout.ts";
import { StadiumMaterials } from "../upstream/disc/src/world/stadium/Materials.ts";
import { lineup, components } from "./disc.js";
import { run } from "./run.js";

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
}

function athlete(scene, p) {
  const body = randomBodyParams(new Rng(340 + p.id));
  body.height = p.attr.height;
  const rig = buildRig(body, { charDetail: 0.6, levels: 1 });
  rig.skinnedMesh.frustumCulled = false;
  rig.skinnedMesh.castShadow = true;
  const kit = p.team ? 0xff5228 : 0x00bfa7;
  for (const [group, color] of Object.entries({
    jersey: kit,
    shorts: p.team ? 0x25293c : 0x132f3a,
    shoes: 0x252b32,
    socks: 0xf7f5ed,
    skin: [0x975d43, 0xc58157, 0x72412b, 0xe1aa80][p.id % 4],
  }))
    rig.materials[rig.groups[group]].color.setHex(color);
  scene.add(rig.root);
  const eyes = ["eye_L", "eye_R"].map((name) => rig.root.getObjectByName(name));
  return { rig, eyes };
}

export function bodycam(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(68, 1, 0.055, 190);
  stadium(scene);
  const disc = new T.Mesh(
    new T.CylinderGeometry(0.135, 0.135, 0.033, 48),
    new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0x555555 }),
  );
  scene.add(disc);
  const actors = new Map(),
    cache = new WeakMap();
  const up = new T.Vector3(0, 1, 0),
    axis = new T.Vector3(0, 0, 1);
  function bake(initial, scenario, engine) {
    const frames = [],
      anim = new Animator({ detail: 0.65 });
    let release = false;
    function pose(t, players, flight, held) {
      if (!anim.get(players[0].id)) {
        for (const p of players) {
          if (!actors.has(p.id)) actors.set(p.id, athlete(scene, p));
          const { rig } = actors.get(p.id);
          rig.skeleton.pose();
          anim.add(rig, p, { id: p.id });
        }
      }
      const handler = anim.get(scenario.pass.id);
      handler.carrying = held;
      if (!held && !release) {
        const { type, power, aim } = scenario.pass;
        const { x, z } = handler.loco.pos;
        handler.release({
          fired: true,
          type,
          power,
          quality: 1,
          tilt: 0,
          aimYaw: Math.atan2(aim[0] - x, aim[1] - z),
        });
        release = true;
      }
      anim.update(1 / 60);
      if (t < 0) return;
      const pos = new T.Vector3(),
        normal = new T.Vector3();
      if (held) anim.discAnchor(scenario.pass.id, pos, normal);
      else if (flight) {
        pos.set(flight.x, flight.height, flight.y);
        normal
          .copy(axis)
          .applyQuaternion(new T.Quaternion().fromArray(flight.orientation));
      }
      const people = new Map();
      for (const p of players) {
        const { rig } = actors.get(p.id);
        const bones = rig.skeleton.bones;
        const rotations = new Float32Array(bones.length * 4);
        bones.forEach((bone, i) => bone.quaternion.toArray(rotations, i * 4));
        people.set(p.id, {
          pos: rig.root.position.clone(),
          rotation: rig.root.quaternion.clone(),
          hip: rig.bones.pelvis.position.clone(),
          rotations,
          speed: p.vel.length(),
          foot: p.foot.contact ? p.foot.planted : null,
        });
      }
      frames.push({
        people,
        pos: flight ? pos : frames.at(-1).pos,
        normal,
        visible: !!flight,
        held,
      });
    }
    run(initial, scenario, {
      ...engine,
      lineup: (start) => lineup(start, engine !== components, pose),
    });
    return frames;
  }
  function draw(result, initial, scenario, engine, t, id, view, yaw, pitch) {
    const feet = view === "feet";
    if (!cache.has(result)) cache.set(result, bake(initial, scenario, engine));
    const frames = cache.get(result);
    const time = Math.min(t * 60, frames.length - 1);
    const a = frames[Math.floor(time)],
      b = frames[Math.ceil(time)],
      mix = time % 1;
    const q = new T.Quaternion();
    for (const [key, { rig }] of actors) {
      const f = a.people.get(key),
        g = b.people.get(key);
      rig.root.position.lerpVectors(f.pos, g.pos, mix);
      rig.root.quaternion.slerpQuaternions(f.rotation, g.rotation, mix);
      rig.bones.pelvis.position.lerpVectors(f.hip, g.hip, mix);
      rig.skeleton.bones.forEach((bone, i) =>
        bone.quaternion
          .fromArray(f.rotations, i * 4)
          .slerp(q.fromArray(g.rotations, i * 4), mix),
      );
      rig.root.visible = key !== id || feet;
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
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return a.people.get(id);
    if (!renderer.getSize(new T.Vector2()).equals(new T.Vector2(w, h)))
      renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    return a.people.get(id);
  }
  return draw;
}
