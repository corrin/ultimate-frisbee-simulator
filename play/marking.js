// O11 starts from a nearby estimate before entering the cut. The runner
// still has to establish the entire stride at the motor's own speed.
export function markingStart(source, offset) {
  if (source.clip !== 2 || source.number !== 4 || source.releaseVideo !== 397 ||
      ![-0.01, 0, 0.01].includes(offset))
    throw Error("Unknown O11 approach comparison");
  const plan = structuredClone(source);
  const cutter = plan.orders.find((p) => p.id === 11 && p.team === 0);
  if (!cutter || cutter.runInTicks === undefined) throw Error("Missing O11 approach");
  cutter.start[0] += offset;
  return plan;
}
