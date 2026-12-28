import * as T from "three";
import { laneRig } from "./lane-rig.js";
import { Animator } from "../upstream/disc/src/entities/Animator.ts";
import { run } from "./run.js";

import capture from "../examples/stride.json" with { type: "json" };
import { B, Pose } from "../upstream/disc/src/entities/anim/Kine.ts";
import { load } from "@hackbuild/organic";
import { PoseInertializer } from "@hackbuild/organic/three";

await load();
const stride = T.AnimationClip.parse(capture);
const elbows = [B.foreArm_L, B.foreArm_R];
const tracks = stride.tracks.map((track) => track.createInterpolant());
function athlete(scene, p) {
  const rig = laneRig(p);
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

export function bakeLane(
  scene,
  actors,
  initial,
  scenario,
  engine,
  observe,
  { weight = (speed) => speed, stops = true, starts = true } = {},
) {
  const transitions = new Map();
  const layer = new Pose(),
    display = new Pose();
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
      const h = anim.get(p.id);
      const running = ["run", "jog", "sprint"].includes(p.state);
      const freeArms =
        p.id !== scenario.pass.id &&
        !h.feet.free &&
        !h.markW &&
        !h.reachPos &&
        !p.anchored;
      const mix =
        running && freeArms && h.feet.parity === h.body.parity
          ? weight(h.body.sp)
          : 0;
      if (mix) {
        for (const [i, id] of elbows.entries())
          layer.setBend(id, tracks[i].evaluate(h.signals.stridePhase)[0]);
        display.copyFrom(h.pose);
        display.blendMask(layer, elbows, mix);
        h.kine.commit(display);
      }
      const idle = p.state === "idle";
      let transition = transitions.get(p.id);
      if ((starts || stops) && freeArms && (idle || running)) {
        // gsiener/disc#68: armTuneFor switches presets at 0.35 m/s.
        const moving = h.body.speed >= 0.35;
        if (!transition) {
          const group = (...names) =>
            new PoseInertializer(
              ["L", "R"].flatMap((side) =>
                names.map((name) => rig.bones[name + "_" + side]),
              ),
            );
          transition = {
            moving,
            idle,
            shoulders: group("clavicle", "upperArm"),
            group,
          };
          transitions.set(p.id, transition);
        }
        if (stops && idle)
          transition.elbows ??= transition.group("foreArm", "hand");
        else if (transition.elbows) {
          transition.elbows?.dispose();
          transition.elbows = undefined;
        }
        if (stops && idle && transition.idle && transition.moving && !moving) {
          transition.shoulders.capture();
          transition.elbows.capture();
        }
        // The stride owns elbow bend at takeoff.
        if (starts && transition.idle && !transition.moving && moving)
          transition.shoulders.capture();
        transition.moving = moving;
        transition.idle = idle;
        transition.shoulders.apply(1 / 60, 0.15);
        transition.elbows?.apply(1 / 60, 0.15);
      } else if (transition) {
        transition.shoulders.dispose();
        transition.elbows?.dispose();
        transitions.delete(p.id);
      }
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
  try {
    run(initial, scenario, {
      ...engine,
      lineup: (start) => engine.lineup(start, pose),
    });
  } finally {
    for (const { shoulders, elbows } of transitions.values()) {
      shoulders.dispose();
      elbows?.dispose();
    }
  }
  return frames;
}
