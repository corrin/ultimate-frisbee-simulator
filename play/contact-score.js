import { groups, max, mean } from "d3";

export const paceTrials = new Map([
  ["paceCutter", ["cutter", "disc"]],
  ["paceDefense", ["defense", "disc"]],
  ["paceAll", ["all", "disc"]],
  ["paceStop", ["all", "stopAll"]],
  ["paceLab", ["all", "labDefense"]],
  ["paceHeading", ["all", "headingDefense"]],
  ["defensePaceHeading", ["defense", "headingDefense"]],
  ["defensePaceStop", ["defense", "stopAll"]],
]);
export const challengers = [
  "lab",
  "visual",
  "stopAll",
  "labDefense",
  "labSpeed",
  "heading",
  "headingDefense",
];
function reception(runs) {
  if (runs.length !== 6 || new Set(runs.map((r) => r.registration)).size !== 6)
    throw Error("Incomplete registration sweep");
  if (
    runs.some(
      (r) =>
        ![r.change, r.gapP95, r.gap, r.nearestGap, r.nearestP95].every(
          Number.isFinite,
        ),
    )
  )
    throw Error("Invalid spacing");
  return {
    nearest: max(runs, (r) => r.nearestP95),
    error: max(runs, (r) => r.gapP95),
    unstable:
      runs.some((r) => r.change > 1e-9) ||
      new Set(runs.map((r) => r.entry)).size > 1,
    timing: max(runs, (r) =>
      r.entry == null ? null : Math.abs(r.entry - r.recordedEntry),
    ),
    missed: runs.some((r) => r.entry == null),
    contact: runs.some((r) => r.contact != null),
    cut: runs.some((r) => r.cutImpulses == null) ? null : runs.some((r) => r.cutImpulses > 0),
    plant: runs.some((r) => r.shifts == null)
      ? "unknown"
      : runs.some((r) => r.shifts > 0)
        ? "shift"
        : "clear",
  };
}

export function scoreReceptions(rows, challenger = "lab") {
  if (!challengers.includes(challenger) && !paceTrials.has(challenger))
    throw Error("Unknown challenger");
  rows = rows.filter((r) => r.engine === "disc" || r.engine === challenger);
  return groups(rows, (r) => r.clip + "/" + r.frame).map(([, runs]) => {
    const { clip, frame, id, defense, third, tracking } = runs[0];
    if (
      runs.length !== 12 ||
      new Set(runs.map((r) => r.registration)).size !== 6 ||
      runs.some(
        (r) =>
          r.id !== id ||
          r.defense !== defense ||
          r.third !== third ||
          r.tracking !== tracking,
      )
    )
      throw Error("Mismatched play");
    const a = reception(runs.filter((r) => r.engine === "disc"));
    const b = reception(runs.filter((r) => r.engine === challenger));
    const delta = b.error - a.error;
    const outcome = (d) =>
      Math.abs(d) <= 1e-9 ? "tie" : d < 0 ? "win" : "loss";
    return {
      clip,
      frame,
      id,
      defense,
      third,
      tracking,
      challenger,
      disc: a.error,
      candidate: b.error,
      delta,
      result: outcome(delta),
      discNearest: a.nearest,
      candidateNearest: b.nearest,
      nearestResult: outcome(b.nearest - a.nearest),
      discUnstable: a.unstable,
      candidateUnstable: b.unstable,
      discMiss: a.missed,
      candidateMiss: b.missed,
      discTiming: a.missed ? null : a.timing,
      candidateTiming: b.missed ? null : b.timing,
      discContact: a.contact,
      candidateContact: b.contact,
      discPlant: a.plant,
      candidatePlant: b.plant,
      discCut: a.cut,
      candidateCut: b.cut,
      review:
        tracking || challenger === "visual" ||
        [a, b].some((r) => r.unstable || r.contact || r.plant !== "clear" || r.cut !== false),
    };
  });
}

export function summary(scores) {
  const both = scores.filter((r) => !r.discMiss && !r.candidateMiss);
  return {
    sharedEntries: both.length,
    discTiming: mean(both, (r) => r.discTiming),
    candidateTiming: mean(both, (r) => r.candidateTiming),
    plays: scores.length,
    disc: mean(scores, (r) => r.disc),
    candidate: mean(scores, (r) => r.candidate),
    ...Object.fromEntries(
      ["win", "loss", "tie"].map((k) => [
        k,
        scores.filter((r) => r.result === k).length,
      ]),
    ),
    ...Object.fromEntries(
      [
        "discUnstable",
        "candidateUnstable",
        "discMiss",
        "candidateMiss",
        "discContact",
        "candidateContact",
        "review",
      ].map((k) => [k, scores.filter((r) => r[k]).length]),
    ),
  };
}
