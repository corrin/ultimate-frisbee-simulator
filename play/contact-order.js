import { lineup, separationControl } from "./disc.js";
import { challengers, paceTrials } from "./contact-score.js";
import {
  labContest,
  labArrival,
  labDefense,
  labHeading,
} from "./lab-contest.js";
import { runApproach, incomingOrder } from "./receiver.js";
import { matchup, spacing, holdWidth } from "./spacing.js";
import { reviewContact } from "./run.js";
import { cross, quantile, max } from "d3";

// Use the same ground footprints as the champion, even for the recorded tracks.
export function referenceContacts(source, frame) {
  const window = source.slice(-19);
  const bodies = lineup(window[0]).read();
  const radii = new Map(bodies.map((p) => [p.id, p.radius]));
  return window.flatMap(({ players }, i) => {
    const recorded = players.map((p) => ({ ...p, radius: radii.get(p.id) }));
    return cross(recorded, recorded)
      .filter(([a, b]) => a.id < b.id)
      .flatMap(([a, b]) => {
        const hit = reviewContact([a, b], i / 10);
        return hit
          ? [
              {
                frame: frame - 18 + i,
                a: a.id,
                b: b.id,
                distance: hit.distance,
                minimum: a.radius + b.radius,
              },
            ]
          : [];
      });
  });
}

export function nearestGaps([cutter, mark, help]) {
  return cutter.map(({ x, y }, i) =>
    Math.min(
      Math.hypot(x - mark[i].x, y - mark[i].y),
      Math.hypot(x - help[i].x, y - help[i].y),
    ),
  );
}

export function compareContact(
  source,
  third,
  engines = ["disc", ...challengers],
  { inspect, lead = false, wide = false } = {},
) {
  const roster = matchup(source, true);
  const routes = [
    ...roster.slice(0, 2),
    roster.find((r) => r.order.id === third),
  ];
  const [id, defense] = roster.slice(0, 2).map((r) => r.order.id);
  if (
    !routes[2] ||
    routes[2].order.mode === "idle" ||
    routes[2].samples[0].team !== 1 ||
    [id, defense].includes(third)
  )
    throw Error("Expected a third moving player");
  if (wide) routes[2] = holdWidth(routes[2]);
  if (lead && engines.includes("lab"))
    throw Error("Cutting Lab does not consume incoming pace");
  const starts = routes.map((r) => (lead ? r.lead : r.samples[0]));
  const incoming = lead
    ? routes
        .map((r) => incomingOrder(r.samples[0], r.lead, r.leadFrames))
        .sort((a, b) => a.id - b.id)
    : null;
  const standard = routes
    .map(({ order, cue }) => ({ order, cue }))
    .sort((a, b) => a.order.id - b.order.id);
  const point = routes[0].samples.at(-1);
  const ref = spacing(
    routes.slice(0, 2).map((r) => r.samples),
    point,
  );
  const recordedNearest = nearestGaps([
    routes[0].samples,
    routes[1].samples,
    source
      .slice(-routes[0].samples.length)
      .map((f) => f.players.find((p) => p.id === third)),
  ]);
  const rows = [];
  for (const name of engines) {
    const [role, engine] = paceTrials.get(name) ?? [null, name];
    if (engine !== "disc" && !challengers.includes(engine))
      throw Error("Unknown contact engine");
    const commands = standard.map(({ order, cue }) => {
      const playerRole = order.id === id ? "cutter" : "defense";
      if (!cue || (role !== "all" && role !== playerRole))
        return { order, cue };
      // Only the first leg's requested pace enters the mock order.
      const at = (i) =>
        source[source.length - 19 + i].players.find((p) => p.id === order.id);
      const pace = incomingOrder(at(cue.index), at(0), cue.index).desiredSpeed;
      return { order, cue: { ...cue, pace } };
    });
    let first;
    for (const indices of [
      [0, 1, 2],
      [0, 2, 1],
      [1, 0, 2],
      [1, 2, 0],
      [2, 0, 1],
      [2, 1, 0],
    ]) {
      const players = indices.map((i) => starts[i]);
      const arrival =
        {
          labSpeed: labArrival,
          labDefense,
          heading: { heading: labHeading },
          headingDefense: { heading: labHeading, defenseOnly: true },
        }[engine] ?? true;
      const stop =
        engine === "stopAll"
          ? starts.map((p) => p.id)
          : ["labSpeed", "heading"].includes(engine)
            ? undefined
            : id;
      // The registration study compares visual spacing with hard contact alone.
      const create = engine === "visual" ? separationControl : lineup;
      const runner =
        engine === "lab"
          ? labContest(players, id)
          : create({ players }, arrival, undefined, stop);
      const run = runApproach(runner, commands, incoming, routes[0].leadFrames);
      const tracks = starts.map((p) =>
        run.frames.map((frame) => frame.find((q) => q.id === p.id)),
      );
      first ??= tracks;
      const change = max(tracks, (track, k) =>
        max(track, (p, i) =>
          Math.hypot(p.x - first[k][i].x, p.y - first[k][i].y),
        ),
      );
      const actual = spacing(tracks, point);
      const gapP95 = quantile(
        actual.gaps.map((g, i) => Math.abs(g - ref.gaps[i])),
        0.95,
      );
      const nearest = nearestGaps(tracks);
      const nearestP95 = quantile(
        nearest.map((g, i) => Math.abs(g - recordedNearest[i])),
        0.95,
      );
      rows.push({
        ...inspect?.(tracks),
        engine: name,
        id,
        defense,
        third,
        registration: players.map((p) => p.id).join("-"),
        change,
        recordedGap: ref.gap,
        gap: actual.gap,
        gapP95,
        nearestGap: nearest.at(-1),
        nearestP95,
        recordedEntry: ref.cutter,
        entry: actual.cutter,
        contact: run.contact?.t,
        shifts: engine === "lab" ? null : run.shifts,
        cutImpulses: engine === "lab" ? null : run.cutExits.length,
      });
    }
  }
  return rows;
}
