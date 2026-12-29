// The same instruction applies to a cutter looking to receive and a
// defender looking to bid. Span is the angle across the disc in mrad.
function read(visual, audible, memory, shoulder) {
  const previous = memory.last;
  const disc = visual.disc;
  memory.last = disc;
  if (!disc) {
    memory.missed = (memory.missed ?? 0) + 1;
    return { look: memory.missed >= 2 ? shoulder : "hold", move: "continue" };
  }
  memory.missed = 0;
  const closing = previous && disc.span > previous.span;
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
