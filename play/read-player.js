import { growthMargin } from "./pass-camera.js";

// The same instruction applies to a cutter looking to receive and a
// defender looking to bid. Span is the angle across the disc in mrad.
function read(visual, audible, memory, shoulder, misses = 2) {
  const disc = visual.disc;
  if (!disc) {
    delete memory.narrowest;
    delete memory.widest;
    delete memory.last;
    memory.closing = false;
    memory.missed = (memory.missed ?? 0) + 1;
    return {
      look: memory.missed >= misses ? shoulder : "hold",
      move: "continue",
    };
  }
  memory.missed = 0;
  // Require two distinct sightings wider than the narrowest in this
  // continuous look. A resolved reversal ends the approach immediately.
  const peak = memory.closing ? memory.widest : memory.last;
  if (peak != null && peak - disc.span > growthMargin) {
    memory.closing = false;
    memory.narrowest = disc.span;
  } else if (memory.closing) {
    memory.widest = Math.max(peak, disc.span);
  } else {
    memory.narrowest = Math.min(memory.narrowest ?? disc.span, disc.span);
    if (
      Math.min(disc.span, memory.last ?? disc.span) - memory.narrowest >
      growthMargin
    ) {
      memory.closing = true;
      memory.widest = Math.max(memory.last, disc.span);
    }
  }
  memory.last = disc.span;
  if (!memory.closing || disc.span < 32)
    return { look: "disc", move: "continue" };
  return { look: "disc", move: "pursue", reach: disc.span >= 100 };
}

export function checkLeft(visual, audible, memory) {
  return read(visual, audible, memory, "left");
}

export function checkRight(visual, audible, memory) {
  return read(visual, audible, memory, "right");
}

export function firstLeft(visual, audible, memory) {
  return read(visual, audible, memory, "left", 1);
}

export function firstRight(visual, audible, memory) {
  return read(visual, audible, memory, "right", 1);
}

export function followPass(visual, audible, memory) {
  return read(visual, audible, memory, "hold");
}

export function keepRunning() {
  return { look: "hold", move: "continue" };
}
