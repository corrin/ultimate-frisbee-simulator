import { readFileSync } from "node:fs";
import { recordedSwing, handlerSwing, isolatedSwing } from "./swing-poses.js";
import opening from "../examples/o6-pivot.json" with { type: "json" };

const tracks = {};
for (const [folder, id] of [
  ["079", "79_92"],
  ["124", "124_09"],
]) {
  tracks[id] = recordedSwing(
    readFileSync(
      "upstream/cmu-mocap/data/" + folder + "/" + id + ".bvh",
      "utf8",
    ),
  );
}
for (const type of ["forehand", "backhand"]) {
  for (const choice of ["still", ...Object.keys(opening.orders)])
    tracks["O6/" + type + "/" + choice] = handlerSwing(choice, type);
  for (const power of [0.05, 1]) {
    for (const hz of [120, 240, 480])
      tracks["O7/" + type + "/" + power + "/" + hz] = isolatedSwing(
        type,
        power,
        hz,
      );
  }
}
process.stdout.write(JSON.stringify(tracks));
