import { autoType, csvFormat, csvParse, mean, quantile } from "d3";
import { readFileSync, writeFileSync } from "node:fs";
import { MathUtils } from "three";
import { route } from "./bends.js";
import { lineup } from "./disc.js";
import { gripRelease, gripStops } from "./hands.js";
import { cutterLead, defensiveLead } from "./pace-orders.js";
import { incomingOrder, runApproach } from "./receiver.js";
import { passage } from "./recording.js";
import { run, withLeadIn } from "./run.js";
import { matchup, spacing } from "./spacing.js";
import play from "../examples/lane.json" with { type: "json" };
import prefix from "../examples/lead-in.json" with { type: "json" };

export function d10Approach() {
  const ref = passage({ ...play, start: prefix.start });
  const lead = ref.slice(0, play.start - prefix.start + 1);
  const start = { ...ref[0], t: (prefix.start - play.start) / 10 };
  const observed = route(ref, 10);
  const stride = Math.round(0.1 / gripRelease.dt);
  const inferred = defensiveLead(lead, prefix);
  const rows = [];
  for (const [model, engine, orders] of [
    ["approach", gripRelease, prefix],
    ["movingStops", gripStops, prefix],
    ["defensiveLead", gripRelease, inferred],
    ["defensiveStops", gripStops, inferred],
  ]) {
    const frames = [];
    run(start, withLeadIn(play, orders), engine, {
      samplePlayers(t, players) {
        if (Math.round((t - start.t) / engine.dt) % stride === 0)
          frames.push({ players });
      },
    });
    const simulated = route(frames, 10);
    // Each half-second chord ends before the original hard plant at tick 296.
    for (let i = 5; i * stride < 296; i++) {
      const a = observed[i].clone().sub(observed[i - 5]);
      const b = simulated[i].clone().sub(simulated[i - 5]);
      rows.push({
        model,
        frame: prefix.start + i,
        recordedSpeed: 2 * a.length(),
        speed: 2 * b.length(),
        recordedHeading: MathUtils.radToDeg(a.angle()),
        heading: MathUtils.radToDeg(b.angle()),
        headingError: MathUtils.radToDeg(a.angleTo(b)),
        error: observed[i].distanceTo(simulated[i]),
      });
    }
  }
  return rows;
}

const read = (name) =>
  csvParse(readFileSync("reports/" + name + ".csv", "utf8"), autoType);

export function transfer(
  { clip, frame, variant, holder, id },
  flags,
  cutter = false,
) {
  const key = { clip, frame, variant, holder, id };
  if (frame < 28) return [{ ...key, excluded: "short" }];
  const source = passage({
    source: "2_" + clip,
    start: frame - 28,
    end: frame,
  });
  const lead = source.slice(0, 11);
  if (lead.some((f) => f.holder !== holder))
    return [{ ...key, excluded: "pivot" }];
  const roster = matchup(source.slice(5), true);
  if (roster[0].order.id !== id || lead[0].holder !== holder)
    throw Error("Recorded reception differs from roster");
  const players = source[0].players.toSorted((a, b) => a.id - b.id);
  const routes = roster
    .map(({ order, cue }) => ({
      order,
      cue: variant === "turn" ? cue : null,
    }))
    .sort((a, b) => a.order.id - b.order.id);
  const moves = players
    .filter((p) => p.id !== holder)
    .map((p) => {
      const end = lead.at(-1).players.find((q) => q.id === p.id);
      const { targetX, targetZ } = incomingOrder(end, p, 10);
      return [-1, p.id, targetX, targetZ, "run"];
    });
  const candidate = defensiveLead(lead, { moves });
  const team = moves.map((m) => m[1]);
  const tracking = flags.some(
    (f) => f.clip === clip && f.frame >= frame - 28 && f.frame <= frame,
  );
  const ref = source.slice(10);
  const point = roster[0].samples.at(-1);
  const recorded = spacing(
    roster.slice(0, 2).map((r) => r.samples),
    point,
  );
  const inferred = cutter && cutterLead(lead, candidate, id);
  const trials = cutter
    ? [
        ["direct", candidate.moves, team, null],
        ["bend", candidate.moves, team, roster[0].cue],
        ["gait", inferred.moves, team, null],
        ["both", inferred.moves, team, roster[0].cue],
      ]
    : [
        ["run", moves, id],
        ["defensiveLead", candidate.moves, id],
        ["movingStops", moves, team],
        ["defensiveStops", candidate.moves, team],
      ];
  return trials.map(([model, orders, stops, cue]) => {
    const runner = lineup({ players, holder }, true, undefined, stops);
    const incoming = orders.map(([, id, targetX, targetZ, mode]) => ({
      id,
      targetX,
      targetZ,
      mode,
    }));
    incoming.push({ id: holder, mode: "idle" });
    const result = runApproach(
      runner,
      cutter
        ? routes.map((r) => (r.order.id === id ? { ...r, cue } : r))
        : routes,
      incoming.sort((a, b) => a.id - b.id),
      10,
    );
    const cutterOrder = incoming.find((o) => o.id === id);
    const frames = result.frames.map((players) => ({ players }));
    const tracks = roster.map((r) => route(frames, r.order.id));
    const simulated = spacing(tracks, point);
    const errors = roster.map((r, j) => {
      const actual = route(ref, r.order.id);
      return quantile(tracks[j], 0.95, (p, i) => p.distanceTo(actual[i]));
    });
    return {
      ...key,
      model,
      ...(cutter
        ? {
            gait: cutterOrder.mode,
            cutterP95: errors[0],
            bend: cue?.index,
            recordedEntry: recorded.cutter,
          }
        : {}),
      tracking,
      contact: result.contact?.t,
      shifts: result.shifts,
      cutExits: result.cutExits.length,
      firstExit: result.cutExits[0]?.t,
      entry: simulated.cutter,
      gapError: Math.abs(simulated.gap - recorded.gap),
      defenseP95: mean(
        errors.filter((_, i) => roster[i].samples[0].team === 1),
      ),
      teamP95: mean(errors),
    };
  });
}

if (import.meta.main) {
  const flags = read("ufa-flags");
  const roster = read("roster");
  const rows = roster.flatMap((r) => transfer(r, flags));
  writeFileSync(
    "reports/cutter-lead.csv",
    csvFormat(roster.flatMap((r) => transfer(r, flags, true))) + "\n",
  );
  writeFileSync("reports/lead-roster.csv", csvFormat(rows) + "\n");
  writeFileSync("reports/d10-approach.csv", csvFormat(d10Approach()) + "\n");
}
