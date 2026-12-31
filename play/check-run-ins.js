import { readFileSync, writeFileSync } from "node:fs";
import { autoType, csvFormat, csvParse, groups, index, range, sort } from "d3";
import { cutRoom } from "./cut-room.js";
import plans from "../examples/whole-play.json" with { type: "json" };

const facing = process.argv.includes("--facing");
const trials = facing ? JSON.parse(readFileSync("examples/facing.json", "utf8")) : plans;
const scouts = csvParse(readFileSync("reports/whole-room.csv", "utf8"), autoType);
const pairs = facing ? [["2-4-7-11", []]] : groups(scouts, (r) => [r.clip, r.pass, r.a, r.b].join("-"));
// Clearing O11 and D12 exposes a later D9/O10 intersection at 240 Hz.
if (!facing) pairs.push(["5-4-9-10", []]);
const all = [];
for (const [key, rows] of pairs) {
  const [clip, pass, a, b] = key.split("-").map(Number);
  const plan = trials.find((p) => p.clip === clip && p.number === pass);
  const pair = [a, b].map((id) => plan.orders.find((p) => p.id === id));
  const shortest = (r) => r.approachA + r.approachB;
  const grid = (entries, hz) => cutRoom(pair, entries, hz).map(({ approach, ...r }) =>
    ({ approachA: approach[0], approachB: approach[1], ...r }));
  const ticks = range(180, facing ? 241 : 217, 6);
  const initial = rows.length ? rows : grid([ticks, ticks], 120);
  const low = index(initial, (r) => r.approachA, (r) => r.approachB);
  const top = sort(initial.filter((r) => r.status !== "support"),
    (r) => -r.through, shortest).slice(0, facing ? 6 : 4);
  const entries = rows.length || facing ?
    ["approachA", "approachB"].map((k) => Array.from(new Set(top.map((r) => r[k])))) :
    [ticks, ticks];
  const choices = grid(entries, 240).map((q) => {
    const { approachA, approachB } = q;
    const r = low.get(approachA).get(approachB);
    return {
      clip, pass, a, b, approachA, approachB,
      status120: r.status, through120: r.through,
      status240: q.status, through240: q.through,
    };
  });
  const accepted = sort(choices.filter((r) => ![r.status120, r.status240].includes("support")),
    (r) => -Math.min(r.through120, r.through240), shortest)[0];
  if (!accepted) throw Error("No viable incoming strides for " + key);
  console.log(key, accepted);
  if (facing) {
    if (accepted.status120 !== "clear" || accepted.status240 !== "clear")
      throw Error("No clear entrance for the chase");
    pair[0].runInTicks = accepted.approachA;
    pair[1].runInTicks = accepted.approachB;
    for (const r of initial)
      if (!choices.some((q) => q.approachA === r.approachA && q.approachB === r.approachB))
        choices.push({ clip, pass, a, b, approachA: r.approachA, approachB: r.approachB,
          status120: r.status, through120: r.through, status240: null, through240: null });
  }
  all.push(...choices.map((c) => ({ ...c, chosen: c === accepted })));
}
const name = facing ? "facing" : "whole";
writeFileSync("reports/" + name + "-run-ins.csv", csvFormat(all) + "\n");
if (facing) writeFileSync("examples/facing.json", JSON.stringify(trials, null, 2) + "\n");
