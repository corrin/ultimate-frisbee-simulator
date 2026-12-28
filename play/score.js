import { quantile, maxIndex } from "d3";

const distance = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const player = (frame, id) => frame.players.find((p) => p.id === id);

function gap(frame, id) {
  const receiver = player(frame, id);
  return Math.min(
    ...frame.players
      .filter((p) => p.team !== receiver.team)
      .map((p) => distance(p, receiver)),
  );
}

export function score(reference, result) {
  const receiver = reference.at(-1).holder;
  const rows = reference[0].players.map(({ id, team }) => {
    const errors = reference.map((frame, i) => {
      if (Math.abs(frame.t - result.frames[i].t) > 1e-6)
        throw Error("Playback clock mismatch");
      return distance(player(frame, id), player(result.frames[i], id));
    });
    const worst = maxIndex(errors);
    return {
      id,
      team,
      median: quantile(errors, 0.5),
      p95: quantile(errors, 0.95),
      worst: errors[worst],
      at: reference[worst].t,
      first: reference[errors.findIndex((e) => e > 0.5)]?.t,
    };
  });
  const last = reference.length - 1;
  const observed = gap(reference[last], receiver);
  const predicted = gap(result.frames[last], receiver);
  const { event } = result;
  const consistent =
    event.kind === "Offensive reach" &&
    event.ids[0] === receiver &&
    Math.abs(event.t - reference[last].t) <= 0.100001;
  return {
    rows,
    receiver,
    observed,
    predicted,
    consistent,
    flagged:
      !consistent ||
      Math.abs(predicted - observed) > 0.5 ||
      rows.some((r) => r.first !== undefined),
  };
}
