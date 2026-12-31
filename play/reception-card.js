import { extent, groups, max, mean } from "d3";

export const engineLabels = {
  disc: "Disc · contact only",
  lab: "Cutting Lab",
  visual: "Visual spacing control",
  stopAll: "Stop all players",
  labDefense: "Combined · defense",
  headingDefense: "Heading · defense",
  heading: "Combined · heading",
  labSpeed: "Combined · all",
};

export function receptionCard(orders, scores, clip, frame) {
  const match = (r) => r.clip === clip && r.frame === frame;
  const data = orders.filter(match);
  if (!data.length) return null;
  const { id, defense, third } = data[0];
  const registration = [id, defense, third].sort((a, b) => a - b).join("-");
  const control = data.find(
    (r) => r.engine === "disc" && r.registration === registration,
  );
  const rows = groups(data, (r) => r.engine).map(([engine, runs]) => {
    const results = scores.filter((r) => r.challenger === engine);
    const series =
      engine === "disc"
        ? scores.filter((r) => r.challenger === "lab")
        : results;
    if (
      runs.length !== 6 ||
      series.length !== 22 ||
      !series.some(match) ||
      !engineLabels[engine]
    )
      throw Error("Incomplete replay comparison");
    return {
      name: engineLabels[engine],
      range: extent(runs, (r) => r.gap),
      entries: runs.filter((r) => r.entry != null).length,
      nearest: max(runs, (r) => r.nearestP95),
      nearestMean: mean(series, (r) =>
        engine === "disc" ? r.discNearest : r.candidateNearest,
      ),
      gap: max(runs, (r) => r.gapP95),
      contact: runs.some((r) => r.contact != null),
      cut: runs.some((r) => r.cutImpulses == null) ? null : runs.some((r) => r.cutImpulses > 0),
      shifted: runs.some((r) => r.shifts == null)
        ? null
        : runs.some((r) => r.shifts > 0),
      unstable:
        runs.some((r) => r.change > 1e-9) ||
        new Set(runs.map((r) => r.entry)).size > 1,
      mean: mean(series, (r) => (engine === "disc" ? r.disc : r.candidate)),
      misses: series.filter((r) =>
        engine === "disc" ? r.discMiss : r.candidateMiss,
      ).length,
      tally: results.length && results.every((r) => r.review)
        ? "Withheld"
        : results.length
        ? ["win", "loss", "tie"]
            .map((k) => results.filter((r) => !r.review && r.result === k).length)
            .join(" / ")
        : "Reference",
    };
  });
  if (!control || rows.length !== Object.keys(engineLabels).length)
    throw Error("Incomplete champion comparison");
  return { id, defense, third, control, rows };
}

export function matchesCard(card, actors, variant, brake, replay) {
  return (
    !!card &&
    variant === "turn" &&
    brake === "stop" &&
    actors.length === 3 &&
    [card.id, card.defense, card.third].every(
      (id, i) => actors[i].order.id === id,
    ) &&
    Math.abs(replay.simulated.gap - card.control.gap) < 1e-9 &&
    Math.abs(replay.p95 - card.control.gapP95) < 1e-9 &&
    (replay.contact?.t ?? null) === card.control.contact &&
    replay.shifts === card.control.shifts &&
    replay.cutExits.length === card.control.cutImpulses &&
    replay.simulated.cutter === card.control.entry
  );
}
