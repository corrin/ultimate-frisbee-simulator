import { readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { autoType, csvFormat, csvParse, greatest, max } from "d3";
import plans from "../examples/whole-play.json" with {type:"json"};
import cameras from "../examples/airborne-checks.json" with {type:"json"};
import { rehearse } from "./rehearse.js";
import { passage } from "./recording.js";
import { wholeScore } from "./whole-score.js";
import { passGrid } from "./pass-clock.js";

// Crossing footage gives a second possible reference for three players.
// Keep it outside every order and check each source coordinate first.
export function chaseLineups(track, first, rows) {
  const byId = new Set([1, 4, 6]), seen = new Set();
  for (const { frame, id, originalX, originalY, x, y } of rows) {
    const p = track[frame - first]?.players.find((a) => a.id === id);
    const key = frame + "-" + id;
    if (!byId.has(id) || !p || p.x !== originalX || p.y !== originalY ||
        !Number.isFinite(x) || !Number.isFinite(y) || seen.has(key))
      throw Error("Mismatched crossing reference");
    seen.add(key);
  }
  if (seen.size !== track.length * byId.size)
    throw Error("Incomplete crossing reference");
  const result = structuredClone(track);
  for (const { frame, id, x, y } of rows) {
    const p = result[frame - first].players.find((a) => a.id === id);
    Object.assign(p, { x, y });
  }
  return result;
}

export function comparison(plan, group) {
  const { clip, number, frame } = plan;
  const check = cameras.find((c) => c.clip === clip && c.pass === number);
  const grid = passGrid(plan, check.tag);
  const track = passage({ source: "2_" + clip, start: frame - grid.pad, end: check.tag });
  for (const [i, row] of track.entries()) row.t = grid.rosterAt(i);
  if (group === "chase" || group === "opening") {
    if (clip !== 2 || number !== 4) throw Error("Wrong throw for the midfield chase");
    const rows = csvParse(readFileSync("examples/" + group + "-reference.csv", "utf8"), autoType);
    return { check, track: chaseLineups(track, frame - grid.pad, rows) };
  }
  return { check, track };
}

export function surfaceLimit(plan, run, hz, group = "whole", phase) {
  const pivot = group === "pivot";
  const event = pivot ? { ids: [8, 14] } : run.contact ?? run.touch;
  if (!event) return;
  const rows = csvParse(readFileSync("reports/" + group + "-contact.csv", "utf8"))
    .filter((r) => +r.clip === plan.clip && +r.pass === plan.number && +r.hz === hz &&
      (!pivot || r.policy === phase));
  const start = pivot ? plan.frame - plan.lead : plan.frame;
  if (
    rows.length !== run.history.length ||
    rows.some((r, i) => +r.frame !== start || +r.tick !== i ||
      +r.t !== run.history[i].t || r.players !== event.ids.join(" ")) ||
    rows.at(-1).stopped !== "True"
  ) throw Error("Shared contact needs a matching moving-surface review");
  const first = rows.find((r) =>
    [r.three, r.ipc, r.tight, r.additive].includes("True"));
  if (rows.some((r, i) => (i === 0 || (first && i > +first.tick)) ? false :
    [r.tight, r.additive].some((v) => !["True", "False"].includes(v))))
    throw Error("Incomplete moving-surface review");
  return first && { t: +first.t };
}

export function rosterErrors({ history }, { ticks, lineups, summary }) {
  const { clip, pass, hz } = summary;
  return history[0].players.map(({ id, x, y, vx, vy, facing }) => {
    const samples = ticks.map(({ t, errors }) =>
      ({ t, ...errors.find((e) => e.id === id) }));
    const observed = lineups.map(({ t, errors }) =>
      ({ t, ...errors.find((e) => e.id === id) }));
    const peak = greatest([...samples, ...observed], (s) => s.miss);
    const velocityError = (t) => {
      const q = samples[t * hz];
      return q ? Math.hypot(q.dx - samples[0].dx, q.dy - samples[0].dy) / t : null;
    };
    const stride = hz / 10;
    const live = samples.map((s, i) => history[i].players.find((p) => p.id === id));
    const worstVelocity = max(samples.slice(stride), (q, i) =>
      Math.hypot(q.dx - samples[i].dx, q.dy - samples[i].dy) * 10);
    const intervals = observed.slice(1).map((q, i) =>
      Math.hypot(q.dx - observed[i].dx, q.dy - observed[i].dy) / (q.t - observed[i].t));
    const accel = max(live.slice(stride), (q, i) =>
      Math.hypot(q.vx - live[i].vx, q.vy - live[i].vy) * 10);
    return {
      clip, pass, hz, id, x, y, vx, vy, facing,
      opening: samples[0]?.miss ?? null, peak: peak?.miss ?? null,
      at: peak?.t ?? null, meanVectorError100ms: velocityError(0.1),
      meanVectorError500ms: velocityError(0.5), meanVectorError1s: velocityError(1),
      worstMeanVectorError100ms: worstVelocity, peakMeanAcceleration100ms: accel,
      firstObserved100ms: intervals[0], worstObserved100ms: max(intervals),
      observedPeak: max(observed, (s) => s.miss),
    };
  });
}

function attemptsFor(group) {
  if (!["whole", "cued", "registered", "facing", "chase", "opening"].includes(group)) throw Error("Unknown comparison");
  return group === "whole" ? plans :
    JSON.parse(readFileSync("examples/" + group + ".json", "utf8"));
}

// Re-run every preceding tick. A position and velocity alone lose the
// stance, current cut, fatigue, support and animation phase. Review the
// full approach to contact since a grazing event can predate a live stop.
export async function rehearseSlice(plan, fromTick, throughTick, {
  group = "registered", hz = 120, bake = false, inspectBody = false,
} = {}) {
  if (!Number.isInteger(fromTick) || fromTick < 0 ||
      !Number.isInteger(throughTick) || throughTick < fromTick)
    throw Error("Invalid pass interval");
  if (!attemptsFor(group).some((p) => isDeepStrictEqual(p, plan)))
    throw Error("Unreviewed throw or cut orders");
  const run = await rehearse(plan, { hz, bake, inspectBody });
  const { check, track } = comparison(plan, group);
  const review = surfaceLimit(plan, run, hz, group);
  const { ticks } = wholeScore(plan, check, track, run, hz, review);
  if (throughTick >= ticks.length)
    throw Error("Slice includes a disputed or missing state");
  return {
    history: run.history.slice(fromTick, throughTick + 1),
    poses: run.poses.slice(fromTick, throughTick + 1),
  };
}

export async function checkWhole(group = "whole") {
  const attempts = attemptsFor(group);
  const summary = [], runners = [], clock = [], exposures = [], lineups = [];
  for (const plan of attempts) {
    const { check, track } = comparison(plan, group);
    for (const hz of [120, 240]) {
      const run = await rehearse(plan, { hz });
      const scored = wholeScore(plan, check, track, run, hz, surfaceLimit(plan, run, hz, group));
      summary.push(scored.summary);
      const key = { clip: plan.clip, pass: plan.number, hz };
      runners.push(...rosterErrors(run, scored));
      clock.push(...scored.ticks.map(({ errors, ...tick }) => ({ ...key, ...tick })));
      lineups.push(...scored.lineups.map(({ errors, ...row }) => ({ ...key, ...row })));
      exposures.push(...scored.exposures.map((e) => ({ ...key, ...e })));
      console.log(csvFormat([scored.summary]).split("\n")[1]);
    }
  }
  for (const [name, data] of Object.entries({ play: summary, players: runners, clock, exposures, lineups }))
    writeFileSync("reports/" + group + "-" + name + ".csv", csvFormat(data) + "\n");
}

if (import.meta.main) await checkWhole(process.argv[2]?.slice(2));
