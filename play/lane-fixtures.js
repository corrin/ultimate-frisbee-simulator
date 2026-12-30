import play from "../examples/lane.json" with { type: "json" };
import bends from "../examples/bend-orders.json" with { type: "json" };
import { components, separationControl, standing } from "./disc.js";

// Keep D5 on the opening heading of the recorded bend. Continuing the
// bend triggers a disputed cut exit before O2 can contest the pass.
export const aroundO11 = {
  ...play, moves: play.moves.map((m) => m[1] === 5 ?
    bends.find((b) => b[1] === 5 && b[0] === 0) : m),
};

// Reproduce the contact rulings conditional on the upstream spacing
// assist. These traces cannot establish a physically valid outcome.
export const assisted = {
  ...standing, lineup: (s, present) => separationControl(s, true, present),
};
export const assistedStop = {
  ...standing, lineup: (s, present) => separationControl(s, true, present, 2),
};
export const assistedChase = {
  ...components, lineup: (s, present) => separationControl(s, false, present),
};
