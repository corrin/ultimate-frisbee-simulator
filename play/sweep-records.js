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
export const pincers = ["pincer", "pincer-feet"];
export const approaches = ["swing", "swing-feet", "stride", "stride-feet", ...pincers];
const groups = ["wider", ...checks, ...approaches];

// At the second D7/O11 approach a coach can ask the cutter or marker to face
// across the lane. A null direction leaves every cut and turn intact.
export function turnRunner(orders, id, degrees, first = 21) {
  const runner = orders.find((q) => q.id === id);
  if (runner?.hz !== 20 || runner.faces.length !== 30 ||
      !Number.isInteger(first) || first < 0 || first >= runner.faces.length ||
      !((id === 11 && runner.team === 0) || (id === 7 && runner.team === 1)) ||
      (degrees !== null && !Number.isFinite(degrees)))
    throw Error("Invalid D7 or O11 turn on the high pass");
  if (degrees === null) return orders;
  const angle = degrees * Math.PI / 180;
  const faces = runner.faces.map((face, k) => k < first ? face : [Math.sin(angle), Math.cos(angle)]);
  return orders.map((p) => p === runner ? { ...runner, faces } : p);
}

// Independent control for the D7/O11 approach runs. The coach turns
// the cutter at 1.05 s. All trials share O9's jump and O12's release.
export function pincerControl(source) {
  const plan = meeting({ source, model: "body7", jumpAt: 1.1 }, { turn: true, bank: true });
  if (!plan.reception.plane) throw Error("Missing O9 hand order");
  plan.orders = turnRunner(plan.orders, 11, -190);
  plan.catchRun = "swing";
  return plan;
}

export function surfacePlan(group) {
  if (!groups.includes(group)) throw Error("Unknown moving-surface comparison");
  if (broadcast.includes(group) || approaches.includes(group)) {
    const source = group.endsWith("-feet") ? "feet" : "lines";
    const route = { source, model: "body7", jumpAt: 1.1 };
    if (pincers.includes(group)) {
      const plan = pincerControl(source);
      plan.catchRun = "takeoff";
      plan.orders = plan.orders.map((p) => {
        if (p.id === 6) return { ...p, runInTicks: 208 };
        if (p.id === 4) return { ...p, runInTicks: 214 };
        return p;
      });
      return plan;
    }
    const plan = meeting(route);
    if (approaches.includes(group)) {
      plan.catchRun = group.split("-")[0];
      plan.reception.grip = "edges";
    }
    return plan;
  }
  if (group === "wider") return markingStart(marks[0], 0.01);
  const [plan] = JSON.parse(readFileSync("examples/pace.json", "utf8"));
  if (group === "pace") return plan;
  const cuts = JSON.parse(readFileSync("reports/sky-cuts.json", "utf8"));
  return highPass(plan, group === "jump" ? "track" : "crown", cuts.find((r) => r.jumpAt === 1.1));
}

function table(group, hz, name, variant) {
  return sweepTable("reports/sweep-" + group + "-2-4-" + hz + "-" + variant + "-" + name + ".csv");
}

export function sweepTable(path) {
  return csvParse(readFileSync(path, "utf8"), (row) => {
    for (const [k, v] of Object.entries(row)) {
      if (v === "False" || v === "True") row[k] = v.toLowerCase();
    }
    return autoType(row);
  });
}

// Each interval applies only to its roster and clock rate.
// Check all flagged participants against the IPC and posed-pair record.
export function verdicts(intervals, pairs, hz, rim = false, station = false) {
  if (station && !rim) throw Error("The O9 station requires a moving rim");
  const total = station ? 1 : 105;
  if (![120, 240].includes(hz)) throw Error("Unexpected UFA clock");
  const records = [];
  let next = 0;
  for (const [tick, r] of intervals.entries()) {
    if (r.tick !== tick || !Number.isFinite(r.t) || Math.abs(r.t - tick / hz) > 1e-9 || r.total !== total ||
        (station && r.handsClear !== true) ||
        !/^[a-zA-Z0-9+/]{43}=$/.test(r.stamp) || !Number.isInteger(r.tested) ||
        r.tested < 0 || r.tested > total)
      throw Error("Missing UFA interval or surface stamp at tick " + tick);
    const panel = pairs.slice(next, next + r.tested);
    next += r.tested;
    if (panel.length !== r.tested || new Set(panel.map((q) => q.a + "/" + q.b)).size !== r.tested ||
        panel.some((q) => q.tick !== tick || !Number.isInteger(q.a) || !Number.isInteger(q.b) ||
          (station && (q.a !== 9 || q.b !== 0)) || !(q.a >= 1 && q.a <= 14) || (!tick && (q.tight != null || q.additive != null)) ||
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
  if (rim ? !broadcast.includes(group) && !approaches.includes(group) : variant !== "surface") throw Error("Unknown O9 rim review");
  if (!groups.includes(group) || ![120, 240].includes(hz)) throw Error("Unknown O12 surface trial");
  const [summary, ...others] = table(group, hz, "play", variant);
  const runners = table(group, hz, "players", variant);
  const intervals = table(group, hz, "intervals", variant);
  if (rim && pincers.includes(group) && intervals.some((r) => r.handsClear !== true))
    throw Error("Incomplete O9 hand separation review");
  const record = verdicts(intervals, table(group, hz, "pairs", variant), hz, rim);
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
    // A defender can hit a cutter before the first warning for O9.
    // Both reviews must flag that same pair on the same posed interval.
    if (approaches.includes(group) && summary.capsules === 0) {
      const event = record.at(-1).warnings;
      if (summary.capsuleAt != null || summary.stopAt == null || summary.stopAt !== ordinary.summary.stopAt ||
          !["Moving surfaces", "Body intersection"].includes(summary.stop) ||
          summary.stop !== ordinary.summary.stop || summary.ids !== ordinary.summary.ids ||
          event.length !== 1 || event[0].ids.length !== 2 || event[0].ids.join(" ") !== summary.ids)
        throw Error("Inconsistent pair before O9's reach");
      deepStrictEqual(event, ordinary.record.at(-1).warnings);
    } else if (!Number.isFinite(summary.capsuleAt) || summary.capsuleAt !== ordinary.summary.stopAt ||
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
