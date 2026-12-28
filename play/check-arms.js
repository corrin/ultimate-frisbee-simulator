import * as T from "three";
import { transfer, map } from "./transfer.js";
import { bakeLane } from "./athlete.js";
import { settled } from "./disc.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };
import { writeFileSync } from "node:fs";
import { mean, median, max, quantile, csvFormat, groups } from "d3";
const samples = [];
const hands = new Map(),
  peaks = new Map();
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

let actors;
for (const [name, weight] of [
  ["original", () => 0],
  ["direct", () => 1],
  ["lane cutters", undefined],
]) {
  actors = new Map();
  bakeLane(
    new T.Scene(),
    actors,
    passage(play)[0],
    play,
    settled,
    (t, p, rig) => {
      if (p.id === play.pass.id || t < 0) return;
      if (name === "lane cutters" && t <= 0.5) {
        for (const side of ["L", "R"]) {
          const key = p.id + side;
          const hand = rig.bones["hand_" + side].getWorldPosition(
            new T.Vector3(),
          );
          if (hands.has(key))
            peaks.set(
              key,
              Math.max(peaks.get(key) ?? 0, hand.distanceTo(hands.get(key))),
            );
          hands.set(key, hand);
        }
      }
      if (p.team !== 0) return;
      for (const side of ["Left", "Right"])
        samples.push({
          name,
          speed: Math.floor(p.vel.length()),
          ...measure(rig.skeleton, side, true),
        });
    },
    { weight, stops: !weight },
  );
}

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
  const { src, result } = transfer(r, name);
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

if (peaks.size !== 26)
  throw Error("Expected both hands of all 13 off-disc players");
console.table({
  hands: peaks.size,
  medianPeakMetres: median(peaks.values()),
  worstPeakMetres: max(peaks.values()),
});
const comparisons = rows
  .filter((r) => r.name === "lane cutters" && r.speed < 6)
  .map((lane) => {
    const refs = rows.filter(
      (r) =>
        r.speed === lane.speed &&
        /^(run|sprint)/.test(r.name) &&
        r.name !== "sprint1_subject2",
    );
    if (refs.length !== 5) throw Error("Missing non-source arm recordings");
    return {
      speed: lane.speed,
      liftError: mean(refs, (r) => Math.abs(r.lift50 - lane.lift50)),
      elbowError: mean(refs, (r) =>
        mean(["elbow05", "elbow50", "elbow95"], (k) =>
          Math.abs(r[k] - lane[k]),
        ),
      ),
    };
  });
console.table(comparisons);
