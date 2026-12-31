import { csvFormat, max, maxIndex, quantile } from "d3";
import { writeFileSync } from "node:fs";
import { passage } from "./recording.js";
import { compareContact } from "./contact-order.js";
import { challengers, paceTrials } from "./contact-score.js";

import { plays as trios } from "./trios.js";
import { crossing } from "./spacing.js";
const plays = [
  { clip: 1, frame: 113, ids: [6, 12, 5] },
  { clip: 2, frame: 86, ids: [11, 7, 14] },
];
const engines = ["disc", ...challengers, ...paceTrials.keys()];
function checkCrossing({ clip, frame, ids }, leadFrames = 0, wide = false) {
  const inspect = (tracks) => {
    if (clip === 1) return crossing(tracks);
    const [cutter, mark] = tracks;
    const gaps = cutter.map((p, i) =>
      Math.hypot(p.x - mark[i].x, p.y - mark[i].y),
    );
    return { peakGap: max(gaps), peakAt: maxIndex(gaps) / 10 };
  };
  const source = passage({
    source: "2_" + clip,
    start: frame - 18 - (leadFrames || 5),
    end: frame,
  });
  const reference = ids.map((id) =>
    source.slice(-19).map((f) => f.players.find((p) => p.id === id)),
  );
  const observed = inspect(reference);
  const runs = compareContact(
    source,
    ids[2],
    engines.filter((e) => !leadFrames || e !== "lab"),
    { inspect, lead: leadFrames > 0, wide },
  );
  return runs.map(
    ({
      engine,
      id,
      defense,
      third,
      registration,
      clearAt,
      clearance,
      peakGap,
      peakAt,
      recordedGap,
      gap,
      recordedEntry,
      entry,
      contact,
      shifts,
      cutImpulses,
    }) => {
      if (id !== ids[0] || defense !== ids[1] || third !== ids[2])
        throw Error("Unexpected crossing trio");
      return {
        clip,
        frame,
        leadFrames,
        wide,
        engine,
        registration,
        recordedClearAt: observed.clearAt,
        clearAt,
        recordedClearance: observed.clearance,
        clearance,
        recordedPeak: observed.peakGap,
        peakGap,
        recordedPeakAt: observed.peakAt,
        peakAt,
        recordedGap,
        gap,
        recordedEntry,
        entry,
        contact,
        shifts,
        cutImpulses,
      };
    },
  );
}
export function sweep() {
  return plays.flatMap((p) =>
    [0, 5, 15].flatMap((n) =>
      (p.clip === 1 ? [false, true] : [false]).flatMap((wide) =>
        checkCrossing(p, n, wide),
      ),
    ),
  );
}
export function widthScreen() {
  return trios.flatMap(({ clip, frame, third, tracking }) => {
    const source = passage({
      source: "2_" + clip,
      start: frame - 23,
      end: frame,
    });
    const help = source
      .slice(-19)
      .map((f) => f.players.find((p) => p.id === third));
    const inspect = ([, , track]) => ({
      helpP95: quantile(track, 0.95, (p, i) =>
        Math.hypot(p.x - help[i].x, p.y - help[i].y),
      ),
    });
    return [false, true].flatMap((lead) =>
      [false, true].map((wide) => {
        const runs = compareContact(source, third, ["disc"], {
          lead,
          wide,
          inspect,
        });
        const r = runs[0];
        if (
          runs.some(
            (t) =>
              t.change !== 0 ||
              t.entry !== r.entry ||
              t.contact !== r.contact ||
              t.shifts !== r.shifts || t.cutImpulses !== r.cutImpulses,
          )
        )
          throw Error("Registration changes the width result");
        return {
          clip,
          frame,
          third,
          tracking,
          lead,
          wide,
          helpP95: r.helpP95,
          gapP95: r.gapP95,
          nearestP95: r.nearestP95,
          recordedEntry: r.recordedEntry,
          entry: r.entry,
          contact: r.contact,
          shifts: r.shifts,
          cutImpulses: r.cutImpulses,
        };
      }),
    );
  });
}
if (import.meta.main) {
  writeFileSync("reports/crossing.csv", csvFormat(sweep()) + "\n");
  writeFileSync("reports/width.csv", csvFormat(widthScreen()) + "\n");
}
