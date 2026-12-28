import { Scene, Vector3 } from "three";
import { greatest } from "d3";
import { bakeLane } from "./athlete.js";
import { settled } from "./disc.js";
import { passage } from "./recording.js";
import play from "../examples/lane.json" with { type: "json" };

const start = passage(play)[0];
const pair = {
  ...start,
  players: start.players.filter((p) => [play.pass.id, 11].includes(p.id)),
};
const stop = { ...play, moves: play.moves.filter((m) => m[1] === 11) };
const results = [];
for (const [initial, scenario] of [
  [pair, stop],
  [start, play],
]) {
  for (const [renderer, weight] of [
    ["upstream", () => 0],
    ["live", undefined],
  ]) {
    const samples = [];
    let previous;
    bakeLane(
      new Scene(),
      new Map(),
      initial,
      scenario,
      settled,
      (t, p, rig) => {
        if (p.id !== 11 || t >= scenario.pass.at) return;
        const hand = rig.bones.hand_R.getWorldPosition(new Vector3());
        const speed = p.vel.length();
        if (previous?.state === "idle" && p.state === "idle") {
          samples.push({
            tick: Math.round(t * 60),
            fromMps: previous.speed,
            toMps: speed,
            handMetres: hand.distanceTo(previous.hand),
            rootMetres: rig.root.position.distanceTo(previous.root),
          });
        }
        previous = {
          hand,
          speed,
          root: rig.root.position.clone(),
          state: p.state,
        };
      },
      weight,
    );
    if (!samples.length) throw Error("Missing O11 idle transition");
    results.push({
      players: initial.players.length,
      renderer,
      ...greatest(samples, (s) => s.handMetres),
    });
  }
}
console.table(results);
