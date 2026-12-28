import { BVHLoader } from "three/addons/loaders/BVHLoader.js";
import {
  AnimationRetargeting,
  applyTPose,
} from "../upstream/retarget/retargeting.js";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
if (
  execFileSync("git", ["-C", "upstream/retarget", "rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim() !== "82f1b8218813547224dd96df1638c950d241824d"
)
  throw Error("Expected pinned UPF retargeting");
export const map = {
  Hips: "pelvis",
  Spine: "spine01",
  Spine1: "spine02",
  Spine2: "chest",
  Neck: "neck",
  Head: "head",
};
for (const [prefix, s] of [
  ["Left", "L"],
  ["Right", "R"],
])
  for (const [a, b] of Object.entries({
    Shoulder: "clavicle",
    Arm: "upperArm",
    ForeArm: "foreArm",
    Hand: "hand",
    UpLeg: "thigh",
    Leg: "shin",
    Foot: "foot",
    Toe: "toe",
  }))
    map[prefix + a] = b + "_" + s;
const srcMap = {
  BelowStomach: "Spine",
  ShouldersUnion: "Spine2",
  LUpLeg: "LeftUpLeg",
  LFoot: "LeftFoot",
  RFoot: "RightFoot",
  LArm: "LeftArm",
  RArm: "RightArm",
  LWrist: "LeftHand",
  RWrist: "RightHand",
};
export function transfer(r, name) {
  const src = new BVHLoader().parse(
    readFileSync("upstream/lafan1/" + name + ".bvh", "utf8"),
  );
  applyTPose(src.skeleton, srcMap);
  applyTPose(
    r.skeleton,
    Object.fromEntries(Object.entries(srcMap).map(([k, v]) => [k, map[v]])),
  );
  const engine = new AnimationRetargeting(src.skeleton, r.skeleton, {
    boneNameMap: map,
    srcPoseMode: AnimationRetargeting.BindPoseModes.CURRENT,
    trgPoseMode: AnimationRetargeting.BindPoseModes.CURRENT,
  });
  const result = engine.retargetAnimation(src.clip);
  for (const name of Object.values(map)) {
    if (!result.tracks.some((track) => track.name === name + ".quaternion"))
      throw Error("Unmapped lane bone " + name);
  }

  return { src, result };
}
