import { readFileSync, writeFileSync } from "node:fs";
import Papa from "papaparse";
import { quantile, mean, groups, csvFormat, sum } from "d3";
import { clampToField } from "../upstream/disc/src/sim/Playbook.ts";
import { BOUNDARY_ROOM_MARGIN } from "../upstream/disc/src/sim/AI.ts";
import { receiverRun } from "./receiver.js";
import { bend, bendOrder, receiverPoints } from "./bends.js";
import { lineups, canLead } from "./recording.js";

const rows = [];
const bends = [];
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
    const points = receiverPoints(reference);
    const cue = bendOrder(points, targetX, targetZ);
    const observed = bend(points).offset;
    const early = { clip, frame: i, id };
    const validLead = i >= 23 && canLead(frames.slice(i - 23, i + 1), id);
    if (validLead) rolling.push(early);
    for (const name of ["baseline", "settled"]) {
      for (const leading of [false, true]) {
        if (leading && !validLead) continue;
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
        if (!leading) {
          const extra = receiverRun(
            reference[0],
            { id, targetX, targetZ, mode: "run" },
            name === "settled" ? id : undefined,
            null,
            cue,
          );
          const pathErrors = extra.samples.map((p, k) =>
            Math.hypot(p.x - reference[k].x, p.y - reference[k].y),
          );
          const direct = bend(receiverPoints(result.samples)).offset;
          const redirected = bend(receiverPoints(extra.samples)).offset;
          if ([observed, direct, redirected].includes(null))
            throw Error("No net travel");
          bends.push({
            clip,
            frame: i,
            id,
            name,
            cue: cue?.index,
            firstX: cue?.targetX,
            firstY: cue?.targetZ,
            observed,
            direct,
            redirected,
            directError: Math.abs(direct - observed),
            redirectedError: Math.abs(redirected - observed),
            p95: output[name],
            redirectedP95: quantile(pathErrors, 0.95),
            shifts: result.shifts,
            redirectedShifts: extra.shifts,
          });
        }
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
writeFileSync("reports/reception-bends.csv", csvFormat(bends) + "\n");
for (const [name, cases] of groups(bends, (r) => r.name)) {
  console.log(
    name,
    cases.filter((r) => r.cue).length,
    ...["directError", "redirectedError", "p95", "redirectedP95"].map((k) =>
      mean(cases, (r) => r[k]),
    ),
    sum(cases, (r) => r.shifts),
    sum(cases, (r) => r.redirectedShifts),
  );
}
