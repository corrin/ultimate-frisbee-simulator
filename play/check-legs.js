import { writeFileSync } from "node:fs";
import { csvFormat, greatest, max, min } from "d3";
import { chaseSupport, supportCase } from "./check-support.js";
import { watchSupport } from "./check-turf.js";
import { runningLayer } from "./receive-stride.js";

// O9 is in the air near receipt. For the other thirteen compare leg
// solvers on the same running requests, including the approaches on which
// the original foot targets change without a motor step.
export const approaches = new Map([[6, 208], [4, 214], [7, 204], [11, 200]]);

export async function comparePlants() {
  const data = [];
  for (const name of ["swing", "strideBody", "watchBody"]) {
    const layer = await runningLayer(name);
    for (let id = 1; id <= 14; id++) {
      if (id === 9) continue;
      const entry = supportCase(id);
      const starts = new Set([entry.prior, approaches.get(id) ?? entry.prior]);
      for (const ticks of starts) for (const hz of [120, 240]) {
        const support = watchSupport();
        const q = chaseSupport(entry, ticks, hz, layer, null, null, support);
        const rows = support.rows;
        const step = greatest(rows, (r) => r.step);
        const loaded = rows.filter((r) => r.loaded);
        if (q.stop || rows.length !== 2 * (170 * hz / 120 + 1) ||
            q.step !== step.step || q.slide !== max(rows, (r) => r.stanceChange))
          throw Error("Incomplete stance at " + id + "/" + ticks + "/" + hz);
        data.push({ name, ...q, at: step.tick, foot: step.side, state: step.state,
          low: min(rows, (r) => r.low), target: max(rows, (r) => r.ankleError),
          pin: max(rows, (r) => r.pinError), motor: max(loaded, (r) => r.difference),
          load: loaded.length, agree: loaded.filter((r) => r.planted).length });
      }
      console.log(name, id, data.length);
    }
  }
  return data;
}

if (import.meta.main)
  writeFileSync("reports/approach-legs.csv", csvFormat(await comparePlants()) + "\n");
