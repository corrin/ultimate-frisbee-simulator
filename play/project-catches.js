import { deepStrictEqual } from "node:assert";
import { gzipSync } from "node:zlib";
import { catchTrial } from "./check-catches.js";
import { clapOrder } from "./receive-orders.js";
import { receivingStation, stations } from "./catch-drill.js";
import { fieldPose } from "./project-strides.js";
import { sweepTable, verdicts } from "./sweep-records.js";

// Follow each hand to its first IPC warning in the last step. The
// second interval assumes uninterrupted flight past the first hand.
export function handArrival(row, closure) {
  if (!row.warning && !closure.length) return null;
  if (!row.warning || closure.length !== 10)
    throw Error("Missing hand intervals");
  const ends = [];
  let uncertain = false;
  for (const [j, hand] of ["L", "R"].entries()) {
    const spans = closure.filter((c) => c.hand === hand);
    deepStrictEqual(spans.map((c) => c.pieces), [1, 8, 16, 32, 64], "Wrong hand clock");
    const gap = j === 0 ? row.leftGap : row.rightGap;
    if (spans[0].overlap !== (gap === 0))
      throw Error("Rim and finger checks disagree");
    for (const c of spans) {
      const { segment: k, pieces: n, start, end, tight, additive, overlap } = c;
      if (c.hz !== row.hz || c.name !== row.name || c.tick !== row.tick ||
          ![tight, additive, overlap].every((x) => typeof x === "boolean") ||
          (k === null ? (tight || additive || overlap || start !== null || end !== null) :
            !Number.isInteger(k) || k < 0 || k >= n || !(tight || additive || overlap) ||
            start !== (row.tick - 1 + k / n) / row.hz ||
            end !== (row.tick - 1 + (k + 1) / n) / row.hz))
        throw Error("Invalid hand interval");
    }
    const fine = spans.at(-1), check = spans.at(-2);
    if (fine.segment === null && check.segment === null && gap > 0) continue;
    if (fine.segment === null || check.segment === null ||
        check.start > fine.start || fine.end > check.end || !fine.tight || !fine.additive)
      uncertain = true;
    else ends.push({ hand, start: fine.start, end: fine.end });
  }
  if (uncertain) return { uncertain: true };
  ends.sort((a, b) => a.start - b.start);
  const [first, next] = ends;
  return first && (!next || first.end <= next.start) ? { first, next } : { uncertain: true };
}

export function drillEvidence() {
  const read = (key) => sweepTable("reports/catch-rim-" + key + ".csv");
  const plays = read("play"), intervals = read("intervals"), pairs = read("pairs");
  const closure = read("closure");
  const trials = [];
  for (const name of Object.keys(stations)) for (const hz of [120, 240]) {
    const match = (r) => r.name === name && r.hz === hz;
    const [summary, ...others] = plays.filter(match);
    const record = verdicts(intervals.filter(match), pairs.filter(match), hz, true, true);
    if (!summary || others.length || summary.id !== 9 || summary.tick + 1 !== record.length ||
        summary.warning !== !!record.at(-1).warnings.length)
      throw Error("Missing O9 drill result");
    const arrival = handArrival(summary, closure.filter(match));
    trials.push({ summary: { ...summary, parts: summary.parts ?? "" }, record, arrival });
  }
  if (plays.length !== trials.length || closure.length !== 10 * plays.filter((q) => q.warning).length ||
      trials.reduce((n, q) => n + q.record.length, 0) !== intervals.length ||
      trials.flatMap((q) => q.record).reduce((n, r) => n + r.tested.length, 0) !== pairs.length)
    throw Error("Unexpected receiving drill evidence");
  return trials;
}

export async function drillFilm({ summary: saved, record }) {
  const { name, hz } = saved;
  const { face, reach } = receivingStation(name);
  const { run, summary } = await catchTrial(name, 9, hz, async ({ tick, t, pairs, stamp, checks }) => {
    const step = record[tick];
    if (!step || stamp !== step.stamp || pairs !== 1 || pairs !== step.pairs ||
        step.rim !== true || Math.abs(t * hz - tick) > 1e-9)
      throw Error("The receiving station moved outside its rim review");
    deepStrictEqual(checks.map((q) => q.ids), step.tested);
    return { tick, pairs, checked: checks.length, warnings: step.warnings, rim: true };
  });
  deepStrictEqual(summary, saved);
  if (run.history.length !== record.length) throw Error("Incomplete receiving station review");
  const steps = run.history.map(({ t, disc, rim, players, landmarks }, tick) => {
    const { hand_L, hand_R } = landmarks.get(9);
    const { toDisc, palms } = run.jumps[tick][0];
    const bend = palms.map((p) => p.bend);
    return { t, disc, rim, players, hand_L, hand_R, toDisc, bend, ...fieldPose(run.poses[tick].get(9)) };
  });
  return gzipSync(JSON.stringify({ name, hz, steps, face, reach, lineup: run.lineup })).toString("base64");
}

export async function catchFilms() {
  const films = [];
  for (const trial of drillEvidence()) {
    const r = trial.summary;
    const close = r.technique === "pancake" ? Math.round((r.aim - clapOrder.lead) * r.hz) : null;
    films.push({ ...r, close, arrival: trial.arrival, film: await drillFilm(trial) });
  }
  return films;
}
