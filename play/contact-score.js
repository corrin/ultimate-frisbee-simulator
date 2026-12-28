import { groups, max, mean } from "d3";

function reception(runs) {
  if (runs.length !== 6 || new Set(runs.map((r) => r.registration)).size !== 6)
    throw Error("Incomplete registration sweep");
  if (runs.some((r) => ![r.change, r.gapP95, r.gap].every(Number.isFinite)))
    throw Error("Invalid spacing");
  return {
    error: max(runs, (r) => r.gapP95),
    unstable:
      runs.some((r) => r.change > 1e-9) ||
      new Set(runs.map((r) => r.entry)).size > 1,
    missed: runs.some((r) => r.entry == null),
    contact: runs.some((r) => r.contact != null),
    plant: runs.some((r) => r.shifts == null)
      ? "unknown"
      : runs.some((r) => r.shifts > 0)
        ? "shift"
        : "clear",
  };
}

export function scoreReceptions(rows) {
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
    const b = reception(runs.filter((r) => r.engine === "lab"));
    const delta = b.error - a.error;
    return {
      clip,
      frame,
      id,
      defense,
      third,
      tracking,
      disc: a.error,
      lab: b.error,
      delta,
      result: Math.abs(delta) <= 1e-9 ? "tie" : delta < 0 ? "win" : "loss",
      discUnstable: a.unstable,
      labUnstable: b.unstable,
      discMiss: a.missed,
      labMiss: b.missed,
      discContact: a.contact,
      labContact: b.contact,
      discPlant: a.plant,
      labPlant: b.plant,
      review:
        tracking ||
        [a, b].some((r) => r.unstable || r.contact || r.plant !== "clear"),
    };
  });
}

export function summary(scores) {
  return {
    plays: scores.length,
    disc: mean(scores, (r) => r.disc),
    lab: mean(scores, (r) => r.lab),
    ...Object.fromEntries(
      ["win", "loss", "tie"].map((k) => [
        k,
        scores.filter((r) => r.result === k).length,
      ]),
    ),
    ...Object.fromEntries(
      [
        "discUnstable",
        "labUnstable",
        "discMiss",
        "labMiss",
        "discContact",
        "labContact",
        "review",
      ].map((k) => [k, scores.filter((r) => r[k]).length]),
    ),
  };
}
