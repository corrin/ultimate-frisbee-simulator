import * as T from "three";
import {
  buildRig,
  randomBodyParams,
} from "../upstream/disc/src/entities/PlayerRig.ts";
import { Animator } from "../upstream/disc/src/entities/Animator.ts";
import { Rng } from "../upstream/disc/src/sim/Rng.ts";
import { run } from "./run.js";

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

export function bakeLane(scene, actors, initial, scenario, engine, observe) {
  const axis = new T.Vector3(0, 0, 1);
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
      observe?.(t, p, rig);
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
    lineup: (start) => engine.lineup(start, pose),
  });
  return frames;
}
