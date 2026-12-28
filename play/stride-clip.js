import {
  AnimationClip,
  AnimationMixer,
  Vector3,
  NumberKeyframeTrack,
} from "three";
import { writeFileSync } from "node:fs";
import { transfer } from "./transfer.js";
import { laneRig } from "./lane-rig.js";
import { settled } from "./disc.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };

const o9 = settled
  .lineup(passage(play)[0])
  .catchBodies()
  .find((p) => p.id === 9);
const rig = laneRig(o9);
function bend(side) {
  const [u, e, w] = ["upperArm", "foreArm", "hand"].map((k) =>
    rig.bones[k + "_" + side].getWorldPosition(new Vector3()),
  );
  return e.clone().sub(u).angleTo(w.sub(e));
}
const sides = ["L", "R"];
const rest = sides.map(bend);
const { result } = transfer(rig, "sprint1_subject2");
const mixer = new AnimationMixer(rig.root);
mixer.clipAction(result).play();
// LAFAN1 contacts at 3698 L, 3708 R and 3718 L. Normalize one cycle and close the loop.
const times = Array.from({ length: 21 }, (_, i) => i / 20);
const tracks = sides.map(
  (side, index) =>
    new NumberKeyframeTrack(
      "foreArm_" + side,
      times,
      times.map((_, i) => {
        mixer.setTime(result.tracks[0].times[3698 + (i % 20)]);
        return bend(side) - rest[index];
      }),
    ),
);
writeFileSync(
  "examples/stride.json",
  JSON.stringify(
    new AnimationClip("sprint1_subject2", 1, tracks).toJSON(),
    (key, value) => (key === "uuid" ? undefined : value),
  ) + "\n",
);
