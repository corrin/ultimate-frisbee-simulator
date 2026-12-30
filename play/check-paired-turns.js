import { autoType, csvFormat, csvParse, min, quantile } from "d3";
import { readFileSync, writeFileSync } from "node:fs";
import { passage } from "./recording.js";
import { matchup, playMatchup, variants } from "./spacing.js";

// Hold the other twelve routes fixed while crossing the two bend requests.
export function pairedTurns({ clip, frame, id, defense, tracking }) {
  const roster = matchup(
    passage({ source: "2_" + clip, start: frame - 23, end: frame }),
    true,
  );
  if (roster[0].order.id !== id || roster[1].order.id !== defense)
    throw Error("Unexpected recorded pair");
  const pair = roster.slice(0, 2);
  const others = roster.slice(2);
  const rows = [];
  for (const [traffic, background] of [
    ["pair", []],
    ["direct", others.map((r) => ({ ...r, cue: null }))],
    ["turn", others],
  ]) {
    for (const variant of variants) {
      const routes = pair.map((r, i) => ({
        ...r,
        cue:
          variant === "turn" || variant === (i ? "defender" : "cutter")
            ? r.cue
            : null,
      }));
      const run = playMatchup([...routes, ...background], "turn");
      const { recorded, simulated, contact, shifts, tracks } = run;
      const errors = pair.map((r, j) =>
        quantile(r.samples, 0.95, (p, i) =>
          Math.hypot(p.x - tracks[j][i].x, p.y - tracks[j][i].y),
        ),
      );
      rows.push({
        clip,
        frame,
        id,
        defense,
        traffic,
        variant,
        tracking,
        cutterCue: routes[0].cue?.index,
        defenderCue: routes[1].cue?.index,
        contact: contact?.t,
        first: contact?.ids.join("/"),
        shifts,
        cutExits: run.cutExits.length,
        firstExit: run.cutExits[0]?.t,
        review: !!(tracking || contact || shifts || run.cutExits.length),
        recordedEntry: recorded.cutter,
        entry: simulated.cutter,
        closestToTarget: min(tracks[0], (p) => {
          const target = pair[0].samples.at(-1);
          return Math.hypot(p.x - target.x, p.y - target.y);
        }),
        recordedClosest: min(recorded.gaps),
        closest: min(simulated.gaps),
        gapError: run.error,
        gapP95: run.p95,
        cutterP95: errors[0],
        defenderP95: errors[1],
      });
    }
  }
  return rows;
}

if (import.meta.main) {
  const cases = csvParse(
    readFileSync("reports/roster.csv", "utf8"),
    autoType,
  ).filter((r) => r.variant === "direct");
  writeFileSync(
    "reports/paired-turns.csv",
    csvFormat(cases.flatMap(pairedTurns)) + "\n",
  );
}
