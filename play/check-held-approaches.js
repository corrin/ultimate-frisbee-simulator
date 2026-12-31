import { autoType, csvFormat, csvParse, pairs } from "d3";
import { readFileSync, writeFileSync } from "node:fs";
import { passage } from "./recording.js";
import { matchup, playMatchup } from "./spacing.js";
import { runApproach } from "./receiver.js";
import { lineup, settled } from "./disc.js";
import { probeGrip } from "./hands.js";
import { gripSight, cutterSight, followFlight } from "./sight.js";

export function heldApproach(
  { clip, frame, id, holder, variant, tracking },
  pairOnly = false,
) {
  const source = passage({
    source: "2_" + clip,
    start: frame - 23,
    end: frame,
  });
  const roster = matchup(source, true).filter(
    (r) => !pairOnly || [id, holder].includes(r.order.id),
  );
  if (roster[0].order.id !== id || source[5].holder !== holder)
    throw Error("Wrong recorded matchup");
  const baseline = pairOnly ? null : playMatchup(roster, variant);
  const engine = probeGrip({
    ...settled,
    lineup: (start, present) => lineup(start, true, present, id),
  });
  const players = source[5].players
    .filter((p) => !pairOnly || [id, holder].includes(p.id))
    .toSorted((a, b) => a.id - b.id);
  const team = engine.lineup({ players, holder });
  const routes = roster
    .map(({ order, cue }) => ({ order, cue: variant === "turn" ? cue : null }))
    .sort((a, b) => a.order.id - b.order.id);
  const samples = [];
  // The motor gets only the original approach. All responses are scored off the same path.
  const replay = runApproach(team, routes, null, 5, (bodies, t) => {
    samples.push({
      bodies,
      t,
      disc: team.heldDisc(),
      wrist: team.throwingHand(),
    });
  });
  if (baseline)
    for (const [j, r] of roster.entries()) {
      for (const [i, s] of samples.entries()) {
        const p = s.bodies.find((p) => p.id === r.order.id);
        const expected = baseline.tracks[j][i];
        if (p.x !== expected.x || p.y !== expected.y)
          throw Error("Observation changed the approach");
      }
    }
  return ["round", "box"].map((shape) => {
    const observations = samples
      .slice(0, -2)
      .map(({ bodies, disc, wrist, t }) => ({
        t,
        visible: cutterSight(bodies, disc, shape, id, holder).disc,
        ...gripSight(bodies, disc, shape, wrist, id, holder),
      }));
    const row = {
      players: players.length,
      clip,
      frame,
      id,
      holder,
      variant,
      shape,
      tracking,
      contact: replay.contact?.t,
      shift: replay.shifted[0]?.t,
      visible: observations.filter((o) => o.visible).length,
      firstVisible: observations.find((o) => o.visible)?.t,
    };
    for (const cue of ["gap", "size", "combined"]) {
      const memory = {};
      const seen = (o) =>
        cue === "combined" ? o.size != null && o.gap != null : o[cue] != null;
      row[cue + "Pairs"] = pairs(observations).filter(
        ([a, b]) => seen(a) && seen(b),
      ).length;
      const first = observations.find(({ gap, size }) =>
        followFlight({ gap, size }, memory, cue),
      );
      if (first && cue !== "combined") {
        row[cue + "Before"] =
          observations[observations.indexOf(first) - 1][cue];
        row[cue + "At"] = first[cue];
      }
      row[cue + "Cut"] =
        first == null ? undefined : (Math.round(first.t * 10) + 2) / 10;
    }
    return row;
  });
}
if (import.meta.main) {
  const cases = csvParse(readFileSync("reports/roster.csv", "utf8"), autoType);
  if (cases.length !== 44) throw Error("Incomplete roster comparisons");
  writeFileSync(
    "reports/held-approaches.csv",
    csvFormat(
      cases.flatMap((r) => [...heldApproach(r), ...heldApproach(r, true)]),
    ) + "\n",
  );
}
