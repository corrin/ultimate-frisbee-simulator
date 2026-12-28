import { Scene, Vector3 } from "three";
import { greatest, median, max } from "d3";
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
export function stopComparison() {
  const results = [];
  for (const [initial, scenario] of [
    [pair, stop],
    [start, play],
  ]) {
    for (const [renderer, options] of [
      ["stride", { stops: false, starts: false }],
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
          if (p.id !== 11) return;
          const hand = rig.bones.hand_R.getWorldPosition(new Vector3());
          const speed = p.vel.length();
          if (previous) {
            samples.push({
              tick: Math.round(t * 60),
              state: p.state,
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
        options,
      );
      const arrival = samples.findIndex(
        (s, i) => s.state === "idle" && i > 0 && samples[i - 1].state === "jog",
      );
      if (arrival < 0) throw Error("Missing O11 idle transition");
      const peak = (rows) => greatest(rows, (s) => s.handMetres);
      const startPeak = peak(samples.slice(0, arrival));
      const stopPeak = peak(samples.slice(arrival));
      results.push({
        players: initial.players.length,
        renderer,
        startMetres: startPeak.handMetres,
        ...stopPeak,
      });
    }
  }
  return results;
}
export function startComparison() {
  return [false, true].map((starts) => {
    const previous = new Map(),
      peaks = new Map();
    bakeLane(
      new Scene(),
      new Map(),
      start,
      play,
      settled,
      (t, p, rig) => {
        if (p.id === play.pass.id || t > 0.5) return;
        for (const side of ["L", "R"]) {
          const key = p.id + side;
          const hand = rig.bones["hand_" + side].getWorldPosition(
            new Vector3(),
          );
          if (previous.has(key))
            peaks.set(
              key,
              Math.max(peaks.get(key) ?? 0, hand.distanceTo(previous.get(key))),
            );
          previous.set(key, hand);
        }
      },
      { starts },
    );
    return {
      starts,
      hands: peaks.size,
      medianMetres: median(peaks.values()),
      maxMetres: max(peaks.values()),
    };
  });
}
if (import.meta.main) {
  console.table(stopComparison());
  console.table(startComparison());
}
