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
  if (receiver == null) throw Error("No recorded receiver at comparison time");
  if (result.frames.length < reference.length)
    throw Error("Incomplete playback");
  for (const [i, frame] of reference.entries()) {
    const actual = result.frames[i];
    if (
      !Number.isFinite(actual.t) ||
      !Number.isFinite(frame.t) ||
      Math.abs(frame.t - actual.t) > 1e-6
    )
      throw Error("Playback clock mismatch");
    if (
      actual.players.length !== frame.players.length ||
      new Set(actual.players.map((p) => p.id)).size !== frame.players.length
    )
      throw Error("Invalid simulated lineup");
    for (const expected of frame.players) {
      const p = player(actual, expected.id);
      if (
        !p ||
        p.team !== expected.team ||
        ![p.x, p.y, expected.x, expected.y].every(Number.isFinite)
      )
        throw Error("Invalid player trace at sample " + i);
    }
  }
  const rows = reference[0].players.map(({ id, team }) => {
    const errors = reference.map((frame, i) => {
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
  const shiftedPlants = result.plants.filter(
    (p) => p.t <= reference[last].t && p.shift > 0,
  );
  const cutExits = (result.cutExits ?? []).filter((p) => p.t <= reference[last].t);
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
    shiftedPlants,
    cutExits,
    flagged:
      cutExits.length > 0 ||
      shiftedPlants.length > 0 ||
      !consistent ||
      Math.abs(predicted - observed) > 0.5 ||
      rows.some((r) => r.first !== undefined),
  };
}
