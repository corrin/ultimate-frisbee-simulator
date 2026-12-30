import { readFileSync, writeFileSync } from "node:fs";
import { cross, csvFormat, least, max, csvParse, autoType, groups } from "d3";
import { MathUtils, Vector2 } from "three";
import base from "../examples/pivot-approach.json" with { type: "json" };
import fits from "../reports/pivot-pair.json" with { type: "json" };
import { cutRoom } from "./cut-room.js";
import { pivotFits, pivotReview } from "./check-pivot-throws.js";
import { surfaceLimit } from "./check-whole.js";

export function faceOrders(p, [ticks, angle]) {
  const faces = angle === null ? undefined : p.cuts.map((v) =>
    new Vector2(...v).rotateAround(new Vector2(), MathUtils.degToRad(angle)).toArray());
  return { ticks, faces };
}

export function approaches() {
  const trials = cross([360, 300, 240, 180], [null, 0, -15, 15, -30, 30]);
  const rows = [];
  for (const order of ["base", "pair"]) {
    const match = order === "base" ? base.orders.filter((p) => [8, 14].includes(p.id)) :
      fits.map((r) => r.order);
    const pair = match.map((p) => ({ ...p, cuts: p.cuts.slice(0, base.lead) }));
    for (const hz of [120, 240]) {
      for (const { approach: [[a, d8], [b, o14]], through, status } of
        cutRoom(pair, [trials, trials], hz, faceOrders))
        rows.push({ order, hz, a, d8, b, o14, through, status });
      console.log(order, hz, rows.length);
    }
  }
  const best = rows.filter((r) => r.hz === 120 && r.status === "clear" &&
    rows.some((s) => s.hz === 240 && s.status === "clear" &&
      ["order", "a", "d8", "b", "o14"].every((k) => r[k] === s[k])));
  if (best.length !== 1) throw Error("Check the two-clock marking options");
  const trial = best[0];
  if (trial.order !== "pair") throw Error("Check the original approach");
  return { rows, plan: markingOrders(trial) };
}

export function markingOrders(trial) {
  const orders = base.orders.map((p) => {
    const other = fits.find((r) => r.order.id === p.id)?.order;
    if (!other) return p;
    const { ticks, faces } = faceOrders(other,
      p.id === 8 ? [trial.a, trial.d8] : [trial.b, trial.o14]);
    return { ...other, runInTicks: ticks, faces };
  });
  return { ...base, orders };
}

// Compare the strongest two-rate trial against the initial orders. No
// conditional flight is taken beyond a cut, support or contact warning.
export function comparePivots() {
  const plan = JSON.parse(readFileSync("examples/pivot-room.json", "utf8"));
  const step = JSON.parse(readFileSync("examples/pivot-step.json", "utf8"));
  return [["raw", base], ["turn", plan], ["step", step]];
}

export async function pivotDuel(orders, options = {}) {
  const tests = csvParse(readFileSync("reports/pivot-throws.csv", "utf8"), autoType);
  const common = groups(tests, (r) => [r.type, r.faceTurn, r.tilt].join("/"))
    .map(([, v]) => v).filter((v) => v.length === 2 && v.every((r) =>
      !r.stopped && r.ground === null && r.seen === r.expected));
  const [candidate] = least(common, (v) => max(v, (r) => r.worst));
  const best = pivotFits(base).find((f) => f.style === candidate.type);
  const inspect = pivotReview(orders, best);
  const runs = [];
  for (const hz of [120, 240])
    runs.push(await inspect(hz, candidate.faceTurn, candidate.tilt, false, options));
  return runs;
}

if (import.meta.main) {
  if (process.argv.includes("--search")) {
    const { rows, plan } = approaches();
    writeFileSync("reports/pivot-room.csv", csvFormat(rows) + "\n");
    writeFileSync("examples/pivot-room.json", JSON.stringify(plan, null, 2) + "\n");
    process.exit(0);
  }
  const matched = [], team = [];
  for (const [version, p] of comparePivots()) {
    const review = (hz, run) => surfaceLimit(p, run, hz, "pivot", version);
    for (const { row, players } of await pivotDuel(p, { review })) {
      matched.push({ version, ...row });
      team.push(...players.map((r) => ({ version, hz: row.hz, ...r })));
    }
  }
  writeFileSync("reports/pivot-duel.csv", csvFormat(matched) + "\n");
  writeFileSync("reports/pivot-players.csv", csvFormat(team) + "\n");
}
