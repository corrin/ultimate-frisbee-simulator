import { BVHLoader } from "three/addons/loaders/BVHLoader.js";
import { AnimationMixer, Group, LoopOnce, Vector3, MathUtils } from "three";
import { passage } from "./recording.js";
import { scriptSlice } from "./motion.js";
import { observePivot, requestPivot } from "./handler-pivot.js";
import { executeSlice } from "./execute-slice.js";
import { standing } from "./disc.js";
import { throwMotion } from "./throw-motion.js";
import opening from "../examples/o6-pivot.json" with { type: "json" };
import lane from "../examples/lane.json" with { type: "json" };

// CMU's RightHand is the wrist joint. Neither skeleton measures a disc.
// The shoulder is a proxy for the acromion in Sasakawa's elbow measure.
function pose(t, bones, cmu = false) {
  const sample = { t };
  for (const [name, rig, lab] of [
    ["hip", "thigh", "UpLeg"],
    ["knee", "shin", "Leg"],
    ["ankle", "foot", "Foot"],
    ["toe", "toe", "ToeBase"],
    ["shoulder", "upperArm", "Arm"],
    ["elbow", "foreArm", "ForeArm"],
    ["wrist", "hand", "Hand"],
  ]) {
    for (const side of ["L", "R"]) {
      const bone = cmu
        ? bones.getBoneByName((side === "L" ? "Left" : "Right") + lab)
        : bones[rig + "_" + side];
      sample[name + side] = bone.getWorldPosition(new Vector3());
    }
  }
  for (const [rig, lab] of [
    ["head", "Head"],
    ["pelvis", "Hips"],
  ]) {
    const bone = cmu ? bones.getBoneByName(lab) : bones[rig];
    sample[rig] = bone.getWorldPosition(new Vector3());
  }
  const { shoulderR, elbowR, wristR } = sample;
  sample.flexion = MathUtils.radToDeg(
    elbowR.clone().sub(shoulderR).angleTo(wristR.clone().sub(elbowR)),
  );
  return sample;
}

export function recordedSwing(bvh) {
  const { clip, skeleton } = new BVHLoader().parse(bvh);
  const root = skeleton.bones[0];
  const group = new Group();
  group.add(root);
  group.scale.setScalar(0.0254 / 0.45);
  const mixer = new AnimationMixer(root),
    action = mixer.clipAction(clip);
  action.setLoop(LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  // The MotionBuilder conversion inserts its own T-pose at sample zero.
  const times = clip.tracks[0].times;
  const samples = [];
  for (const t of times.subarray(1)) {
    mixer.setTime(t);
    group.updateMatrixWorld(true);
    samples.push(pose(t - times[1], skeleton, true));
  }
  return { dt: times[1], samples };
}

export function handlerSwing(choice, type) {
  const { source, release } = opening;
  const frames = passage({ source, start: 0, velocities: true });
  const plan = scriptSlice(
    frames,
    0,
    release + 6,
    "sprint",
    [release],
    "stride",
  );
  if (choice !== "still") requestPivot(plan, choice);
  const samples = [];
  const trace = observePivot(type, release, true, (t, bones) => {
    if (t >= release / 10 - 0.65) samples.push(pose(t, bones));
  });
  plan.start.preparation.onStride = trace.onStride;
  const { attempts, shifts, contact, cutExits } = executeSlice(plan, {
    observe: trace.observe,
    releaseSupport: trace.releaseSupport,
  });
  const blocked =
    attempts[0].blocked ?? (shifts || contact ? "Support or contact" :
      cutExits.length ? "Cut impulse" : null);
  return { dt: standing.dt, choice, type, key: release / 10, blocked, samples };
}

export function isolatedSwing(type, power, hz) {
  const player = passage(lane)[0].players.find((p) => p.id === lane.pass.id);
  const samples = [];
  const { mount } = throwMotion(
    player,
    { ...lane.pass, type, power },
    {
      dt: 1 / hz,
      measure(t, bones) {
        samples.push(pose(t, bones));
      },
    },
  );
  return {
    dt: 1 / hz,
    type,
    power,
    key: 0,
    blocked: mount.history.find((p) => p.blocked)?.blocked ?? null,
    samples,
  };
}
