import { deepStrictEqual } from "node:assert";
import { readFileSync } from "node:fs";
import { autoType, csvParse } from "d3";
import marks from "../examples/coverage.json" with { type: "json" };
import { markingStart } from "./marking.js";
import { highPass } from "./sky.js";
import { meeting } from "./reception-play.js";

import manifest from "../reports/surface-reviews.json" with { type: "json" };

export const checks = manifest.checks;
export const broadcast = ["broadcast", "broadcast-feet"];
const groups = ["wider", ...checks];

export function surfacePlan(group) {
  if (!groups.includes(group)) throw Error("Unknown moving-surface comparison");
  if (broadcast.includes(group))
    return meeting({ source: group === "broadcast" ? "lines" : "feet", model: "body7", jumpAt: 1.1 });
  if (group === "wider") return markingStart(marks[0], 0.01);
  const [plan] = JSON.parse(readFileSync("examples/pace.json", "utf8"));
  if (group === "pace") return plan;
  const cuts = JSON.parse(readFileSync("reports/sky-cuts.json", "utf8"));
  return highPass(plan, group === "jump" ? "track" : "crown", cuts.find((r) => r.jumpAt === 1.1));
}

function table(group, hz, name, variant) {
  const path = "reports/sweep-" + group + "-2-4-" + hz + "-" + variant + "-" + name + ".csv";
  return csvParse(readFileSync(path, "utf8"), (row) => {
    for (const [k, v] of Object.entries(row)) {
      if (v === "False" || v === "True") row[k] = v.toLowerCase();
    }
    return autoType(row);
  });
}

// A cached interval only applies to these two teams at this clock rate.
// Check all flagged participants against the IPC and posed-pair record.
export function verdicts(intervals, pairs, hz, rim = false) {
  if (![120, 240].includes(hz)) throw Error("Unexpected UFA clock");
  const records = [];
  let next = 0;
  for (const [tick, r] of intervals.entries()) {
    if (r.tick !== tick || !Number.isFinite(r.t) || Math.abs(r.t - tick / hz) > 1e-9 || r.total !== 105 ||
        !/^[a-zA-Z0-9+/]{43}=$/.test(r.stamp) || !Number.isInteger(r.tested) ||
        r.tested < 0 || r.tested > 105)
      throw Error("Missing UFA interval or surface stamp at tick " + tick);
    const panel = pairs.slice(next, next + r.tested);
    next += r.tested;
    if (panel.length !== r.tested || new Set(panel.map((q) => q.a + "/" + q.b)).size !== r.tested ||
        panel.some((q) => q.tick !== tick || !Number.isInteger(q.a) || !Number.isInteger(q.b) ||
          !(q.a >= 1 && q.a <= 14) || (!tick && (q.tight != null || q.additive != null)) ||
          !(q.b === 0 || (q.b > q.a && q.b <= 14)) || !Number.isFinite(q.gap) || q.gap < 0 ||
          [q.three, q.ipc, ...(tick ? [q.tight, q.additive] : [])].some((b) => typeof b !== "boolean")))
      throw Error("Incomplete player or disc sweep at tick " + tick);
    const warnings = panel.filter((p) => {
      const flag = p.three || p.ipc || p.tight || p.additive;
      if (!rim) return flag;
      const retry = p.a === 9 && !p.b && p.additive && !p.tight && !p.three && !p.ipc && p.gap > 0;
      if (p.parts !== (retry ? 48 : 0) || !(retry ? [0, 16, 32, 48] : [0]).includes(p.clear))
        throw Error("Incomplete rim checks at tick " + tick);
      return flag && !(retry && p.clear === p.parts);
    })
      .map(({ a, b }) => ({ ids: b === 0 ? [a] : [a, b] }));
    if (JSON.stringify(warnings) !== JSON.stringify(JSON.parse(r.events)) ||
        warnings.length !== r.warnings || (warnings.length && tick !== intervals.length - 1))
      throw Error("The surface verdict and its evidence disagree");
    records.push({ stamp: r.stamp, pairs: r.total, tested: panel.map((p) => [p.a, p.b]), warnings,
      ...(rim && { rim: true }) });
  }
  if (!records.length || next !== pairs.length) throw Error("Missing contact intervals");
  return records;
}

export function recordedPass(group, hz, variant = "surface") {
  const rim = variant === "rim";
  if (rim ? !broadcast.includes(group) : variant !== "surface") throw Error("Unknown O9 rim review");
  if (!groups.includes(group) || ![120, 240].includes(hz)) throw Error("Unknown O12 surface trial");
  const [summary, ...others] = table(group, hz, "play", variant);
  const runners = table(group, hz, "players", variant);
  const record = verdicts(table(group, hz, "intervals", variant), table(group, hz, "pairs", variant), hz, rim);
  if (others.length || summary?.group !== group || summary.variant !== variant || summary.hz !== hz ||
      summary.clip !== 2 || summary.pass !== 4 ||
      (summary.stopAt !== null && Math.abs(summary.stopAt * hz - (record.length - 1)) > 1e-9) ||
      (summary.stopAt === null && record.length !== 1 + 1.5 * hz) ||
      runners.length !== 14 || runners.some((p, i) => p.id !== i + 1 || p.hz !== hz || p.clip !== 2 || p.pass !== 4))
    throw Error("Mismatched O12 reception trial");
  if (rim) {
    const ordinary = recordedPass(group, hz, "surface");
    deepStrictEqual(ordinary.record.map((s) => s.stamp),
      record.slice(0, ordinary.record.length).map((s) => s.stamp));
    if (!Number.isFinite(summary.capsuleAt) || summary.capsuleAt !== ordinary.summary.stopAt ||
        !Number.isInteger(summary.capsules) || summary.capsules < 1 ||
        summary.stop !== "Possible touch" || summary.ids !== 9 ||
        summary.stopAt == null || record.at(-1).warnings.length !== 1 ||
        record.at(-1).warnings[0].ids.join() !== "9")
      throw Error("Inconsistent O9 contact time");
  }
  return {
    record, summary: { ...summary, method: group, ids: String(summary.ids ?? "") },
    runners: runners.map((row) => ({ ...row, method: group })),
  };
}
