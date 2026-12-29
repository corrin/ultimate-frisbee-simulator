import { growthMargin } from "./pass-camera.js";

// The same instruction applies to a cutter looking to receive and a
// defender looking to bid. Span is the angle across the disc in mrad.
function read(visual, audible, memory, shoulder) {
  const disc = visual.disc;
  if (!disc) {
    memory.widths = [];
    memory.missed = (memory.missed ?? 0) + 1;
    return { look: memory.missed >= 2 ? shoulder : "hold", move: "continue" };
  }
  memory.missed = 0;
  const widths = (memory.widths ??= []);
  const closing = disc.span - Math.min(...widths) > growthMargin;
  widths.push(disc.span);
  if (widths.length > 2) widths.shift();
  if (!closing || disc.span < 32) return { look: "disc", move: "continue" };
  return { look: "disc", move: "pursue", reach: disc.span >= 100 };
}

export function checkLeft(visual, audible, memory) {
  return read(visual, audible, memory, "left");
}

export function checkRight(visual, audible, memory) {
  return read(visual, audible, memory, "right");
}

export function followPass(visual, audible, memory) {
  return read(visual, audible, memory, "hold");
}

export function keepRunning() {
  return { look: "hold", move: "continue" };
}
