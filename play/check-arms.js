import * as T from "three";
import { BVHLoader } from "three/addons/loaders/BVHLoader.js";
import {
  AnimationRetargeting,
  applyTPose,
} from "../upstream/retarget/retargeting.js";
import { bakeLane } from "./athlete.js";
import { settled } from "./disc.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };
import { readFileSync, writeFileSync } from "node:fs";
import { quantile, csvFormat, groups } from "d3";
import { execFileSync } from "node:child_process";

if (
  execFileSync("git", ["-C", "upstream/retarget", "rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim() !== "82f1b8218813547224dd96df1638c950d241824d"
)
  throw Error("Expected pinned UPF retargeting");
const map = {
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
const samples = [];
function measure(skeleton, side, target) {
  const [u, e, h, hips, neck] = [
    side + "Arm",
    side + "ForeArm",
    side + "Hand",
    "Hips",
    "Neck",
  ].map((n) =>
    skeleton
      .getBoneByName(target ? map[n] : n)
      .getWorldPosition(new T.Vector3()),
  );
  const humerus = e.clone().sub(u);
  const elbow = T.MathUtils.radToDeg(humerus.angleTo(h.sub(e)));
  const lift = T.MathUtils.radToDeg(humerus.angleTo(hips.sub(neck)));
  if (!Number.isFinite(elbow + lift)) throw Error("Invalid arm pose");
  return { elbow, lift };
}

const actors = new Map();
bakeLane(
  new T.Scene(),
  actors,
  passage(play)[0],
  play,
  settled,
  (t, p, rig) => {
    if (p.id === play.pass.id || p.team !== 0 || t < 0) return;
    for (const side of ["Left", "Right"])
      samples.push({
        name: "lane cutters",
        speed: Math.floor(p.vel.length()),
        ...measure(rig.skeleton, side, true),
      });
  },
);

for (const name of [
  "run1_subject2",
  "run1_subject5",
  "run2_subject1",
  "run2_subject4",
  "sprint1_subject2",
  "sprint1_subject4",
]) {
  const r = actors.get(9).rig;
  r.skeleton.pose();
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

  const a = new T.AnimationMixer(src.skeleton.bones[0]),
    b = new T.AnimationMixer(r.root);
  for (const [m, c] of [
    [a, src.clip],
    [b, result],
  ]) {
    const action = m.clipAction(c).setLoop(T.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
  }

  let prev, pt;
  for (const t of src.clip.tracks[0].times) {
    a.setTime(t);
    b.setTime(t);
    const hips = src.skeleton.bones[0].position;
    if (prev) {
      const speed = Math.floor(
        Math.hypot(hips.x - prev.x, hips.z - prev.z) / 100 / (t - pt),
      );
      for (const side of ["Left", "Right"]) {
        const measured = measure(src.skeleton, side, false);
        const mapped = measure(r.skeleton, side, true);
        samples.push({
          name,
          speed,
          ...measured,
          elbowError: Math.abs(measured.elbow - mapped.elbow),
          liftError: Math.abs(measured.lift - mapped.lift),
        });
      }
    }
    prev = hips.clone();
    pt = t;
  }
  a.stopAllAction();
  b.stopAllAction();
}
const rows = [];
for (const [name, series] of groups(samples, (r) => r.name)) {
  for (const [speed, group] of groups(series, (r) => r.speed).sort(
    ([a], [b]) => a - b,
  )) {
    const q = (k, p) => quantile(group, p, (r) => r[k]);
    rows.push({
      name,
      speed,
      arms: group.length,
      elbow05: q("elbow", 0.05),
      elbow50: q("elbow", 0.5),
      elbow95: q("elbow", 0.95),
      lift50: q("lift", 0.5),
      elbowError95: q("elbowError", 0.95),
      liftError95: q("liftError", 0.95),
    });
  }
}
writeFileSync("reports/arms.csv", csvFormat(rows) + "\n");
