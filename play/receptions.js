import { readFileSync, writeFileSync } from "node:fs";
import Papa from "papaparse";
import { quantile, mean, groups, csvFormat, sum } from "d3";
import { clampToField } from "../upstream/disc/src/sim/Playbook.ts";
import { BOUNDARY_ROOM_MARGIN } from "../upstream/disc/src/sim/AI.ts";
import { receiverRun } from "./receiver.js";
import { lineups } from "./recording.js";

const rows = [];
const rolling = [];
for (const clip of [1, 2, 3, 4, 5]) {
  const { data, errors } = Papa.parse(
    readFileSync("data/2_" + clip + ".csv", "utf8"),
    { header: true, dynamicTyping: true, skipEmptyLines: true },
  );
  if (errors.length) throw Error(JSON.stringify(errors));
  const frames = lineups(data, 0, Math.max(...data.map((r) => r.frame)));
  let last = 0;
  for (const [i, f] of frames.entries()) {
    if (!f.holder || f.holder === frames[last].holder) continue;
    const { holder: id } = f;
    const player = (frame) => frame.players.find((p) => p.id === id);
    const p = player(f),
      targetX = Math.round(p.x * 2) / 2,
      targetZ = Math.round(p.y * 2) / 2;
    const aim = { x: 48.77 / 2 - targetZ, z: targetX - 109.73 / 2 };
    const inside = clampToField(aim, BOUNDARY_ROOM_MARGIN);
    const row = { clip, frame: i, id, targetX, targetZ };
    rows.push(row);
    const duration = i - last;
    last = i;
    if (p.team !== 0) row.exclude = "turnover";
    else if (duration < 18) row.exclude = "short";
    else if (aim.x !== inside.x || aim.z !== inside.z)
      row.exclude = "perimeter";
    if (row.exclude) continue;
    const reference = frames.slice(i - 18, i + 1).map(player);
    const early = { clip, frame: i, id };
    rolling.push(early);
    for (const name of ["baseline", "settled"]) {
      for (const leading of [false, true]) {
        const result = receiverRun(
          reference[0],
          { id, targetX, targetZ, mode: "run" },
          name === "settled" ? id : undefined,
          leading ? player(frames[i - 23]) : undefined,
        );
        const errors = result.samples.map((s, j) =>
          Math.hypot(s.x - reference[j].x, s.y - reference[j].y),
        );
        const output = leading ? early : row;
        output[name] = quantile(errors, 0.95);
        output[name + "Shifts"] = result.shifts;
        if (leading) {
          early.entryError = errors[0];
          early.entrySpeed = result.samples[0].speed;
          early[name + "Delta"] = early[name] - row[name];
        }
      }
    }
  }
}
for (const [clip, cases] of groups(
  rows.filter((r) => !r.exclude),
  (r) => r.clip,
))
  console.log(
    clip,
    cases.length,
    mean(cases, (r) => r.baseline),
    mean(cases, (r) => r.settled),
    sum(cases, (r) => r.baselineShifts),
    sum(cases, (r) => r.settledShifts),
  );
writeFileSync("reports/receptions.csv", csvFormat(rows) + "\n");
writeFileSync("reports/reception-starts.csv", csvFormat(rolling) + "\n");
