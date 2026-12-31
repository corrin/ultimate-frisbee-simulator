import { readFileSync, writeFileSync } from "node:fs";
import { cross, csvFormat, group, least, max, range, scaleLinear } from "d3";
import { MathUtils, Vector3 } from "three";
import { throwCues } from "./throw-motion.js";
import { referencePivot } from "./rehearse.js";
import { comparison } from "./check-whole.js";
import { throwGoal, observations, launch } from "./check-windup.js";
import { passage } from "./recording.js";

const vector = (a) => new Vector3().fromArray(a);
const point = (p) => [p.x, p.y];

// The next cut belongs to the return run. A handler who is still holding
// past the middle exposure keeps the last pivot instruction.
export function pivotOrders({ orders, holder, lead }) {
  return orders.map((p) => {
    if (p.id !== holder) return p;
    const last = lead * p.hz / 10 - 1;
    if (!Number.isInteger(last) || !p.cuts[last]) throw Error("Missing return cut");
    return { ...p, cuts: p.cuts.map((cut, i) => i > last ? p.cuts[last] : cut) };
  });
}

export function pivotReview(plan, fit) {
  const { clip, number: pass, holder: id, frame, lead, lineupLag } = plan;
  const { goal, request, heading } = throwGoal(fit);
  const { type, power } = request;
  const evidence = observations(plan, comparison(plan).check);
  const track = passage({ source: "2_" + clip, start: frame - lead - 1, end: frame });
  if (track.some((row) => row.holder !== id)) throw Error("Uncertain pivot before release");
  const times = track.map((_, i) => (i - 1) / 10 + lineupLag);
  const reference = scaleLinear().domain(times).range(track.map((row) =>
    [...row.players].sort((a, b) => a.id - b.id).map(point)));
  return async (hz, faceTurn, tilt, isolate = false, options = {}) => {
    const throughTick = hz * lead / 10;
    const face = heading + MathUtils.degToRad(faceTurn);
    const cues = throwCues({ type, power, tilt, heading, face }, 1 / hz, throughTick);
    const { follow = 0, review, ...display } = options;
    const run = await referencePivot(pivotOrders(plan), id, cues, {
      ...display, hz, throughTick: throughTick + follow, isolate,
    });
    if (follow) return { run };
    const warning = review?.(hz, run);
    const early = warning && (!run.contact || warning.t < run.contact.t);
    const history = early ? run.history.slice(0, Math.round(warning.t * hz) + 1) : run.history;
    const end = history.at(-1);
    const { contact, shift, touch, ground } = run;
    const reason = early ? "Moving contact review" : contact?.kind ?? shift?.kind ?? (shift ? "Foot shift" :
      touch ? "Disc contact" : ground !== undefined ? "Ground" : end.supportIssue);
    if (!reason && (history.length !== throughTick + 1 || !end.pivot))
      throw Error("Incomplete pivot");
    const players = end.players.map((p) => {
      const positions = history.map((f) => f.players.find((q) => q.id === p.id));
      const simulated = scaleLinear().domain(history.map((f) => f.t)).range(positions.map(point));
      const observations = times.filter((t) => t >= 0 && (reason ? t < end.t : t <= end.t));
      const errors = (t) => {
        const [x, y] = reference(t)[p.id - 1];
        const [a, b] = history.length > 1 ? simulated(t) : point(p);
        return [a - x, b - y];
      };
      const lineups = observations.map(errors);
      const velocity = max(lineups.slice(1), ([x, y], i) =>
        Math.hypot(x - lineups[i][0], y - lineups[i][1]) * 10);
      const peak = max([...history.filter((f) => !reason || f.t < end.t).map((f) => errors(f.t)),
        ...lineups], (v) => Math.hypot(...v));
      return { id: p.id, peak, velocity };
    });
    const handler = players.find((p) => p.id === id);
    const base = {
      clip, pass, hz, id, type, faceTurn, tilt, isolate,
      ticks: history.length, last: end.t,
      stopped: reason ?? null, gripReview: end.gripFault?.kind,
      involved: early ? "8 14" : (contact?.ids ?? touch?.ids ?? []).join(" "),
      peak: max(players, (p) => p.peak), speedError: max(players, (p) => p.velocity),
      throwerPeak: handler.peak, throwerSpeed: handler.velocity,
    };
    if (reason) return { run, players, row: base };
    const pos = vector(end.disc);
    const grip = {
      id, pos, normal: vector(end.normal),
      velocity: pos.clone().sub(vector(history.at(-2).disc)).multiplyScalar(hz),
    };
    const row = {
      ...base, x: pos.x, y: pos.z, height: pos.y,
      ...launch(request, grip, true, goal, hz, evidence),
    };
    return { run, players, row };
  };
}

export function pivotFits(plan) {
  const report = JSON.parse(readFileSync("reports/whole-play-fits.json", "utf8"));
  const { attempts } = report.find((p) => p.clip === plan.clip && p.number === plan.number);
  return Array.from(group(attempts.filter((s) => s.status === "airborne"), (s) => s.style).values(),
    (trials) => least(trials, (r) => r.worst));
}

if (import.meta.main) {
  const plan = JSON.parse(readFileSync("examples/pivot-approach.json", "utf8"));
  const rows = [];
  for (const fit of pivotFits(plan)) {
    const review = pivotReview(plan, fit);
    for (const hz of [120, 240]) {
      for (const [face, tilt] of cross(range(-180, 180, 22.5), [-1, -0.5, 0, 0.5, 1])) {
        const { row } = await review(hz, face, tilt, true);
        rows.push(row);
        console.log(rows.length, row.type, row.hz, row.stopped ?? row.startGap, row.worst);
      }
    }
  }
  writeFileSync("reports/pivot-throws.csv", csvFormat(rows) + "\n");
}
