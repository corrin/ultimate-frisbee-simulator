import { writeFileSync } from "node:fs";
import { csvFormat, max, scaleLinear } from "d3";
import { Vector3 } from "three";
import { comparison } from "./check-whole.js";
import { enterCut, surfaceRoom } from "./cut-room.js";
import { openingLineup } from "./motion.js";
import { runningLayer } from "./receive-stride.js";
import { strideWindows } from "./stride-windows.js";
import { markJoints } from "./check-mark-run.js";
import { pincerControl, sweepTable, turnRunner } from "./sweep-records.js";

const play = pincerControl("lines");
const { track } = comparison(play, "opening");
const preparations = openingLineup({ players: play.orders.map(
  ({ id, team, start: [x, y, vx, vy], approachFace }) => ({ id, team, x, y, vx, vy, approachFace }),
) }, "stride3").start.preparation;

// Vary only the run-in duration. Repeat the O12 play up to
// the last clear pose at both rates, including the same cuts and turns.
export function supportCase(id) {
  const order = play.orders.find((q) => q.id === id);
  if (!order || id === play.reception.id) throw Error("Expected an off-disc runner on O12's pass");
  const prior = order.runInTicks ?? preparations.playerTicks?.[id] ?? preparations.ticks;
  const target = scaleLinear().domain(track.map((q) => q.t))
    .range(track.map(({ players }) => {
      const p = players.find((p) => p.id === id);
      return [p.x, p.y];
    }));
  return { order, prior, target };
}

export function chaseSupport({ order, prior, target }, ticks, hz, layer, trace, poses, support) {
  const { id } = order;
  const trial = { id, hz, ticks, original: ticks === prior };
  const shifts = [], samples = [];
  let runner, last;
  try {
    runner = enterCut(order, ticks, hz, layer);
    for (let tick = 0; tick <= hz * 170 / 120; tick++) {
      if (!runner.advance(tick)) return { ...trial, stop: "Cut", tick };
      const { rig, handle } = runner.rig;
      if (support) support.inspectStance(tick, [runner.rig], [[id, runner.surface(tick).geometry]]);
      const { loco, feet } = handle;
      const t = tick / hz;
      const p = runner.read();
      const [x, y] = target(t);
      if (poses && t >= 1.2) poses.push({ id, hz, ticks, tick, t, ...markJoints(rig) });
      samples.push({ t, position: [p.x, p.y], errors: [{ id, dx: p.x - x, dy: p.y - y }] });
      const feetAt = { t: loco.foot.t };
      for (const side of ["L", "R"]) {
        const foot = feet[side];
        const ankle = rig.bones["foot_" + side].getWorldPosition(new Vector3());
        const planted = !feet.free && foot.contact;
        const start = last?.[side];
        const held = start?.planted && planted && last.t === loco.foot.t;
        const step = start ? start.ankle.distanceTo(ankle) : 0;
        const slide = held ? start.pin.distanceTo(foot.plant) : 0;
        shifts.push({ side, tick, step, slide });
        if (trace) trace.push({ ...trial, tick, side, t, state: loco.state, planted, held: !!held,
          motorSide: loco.foot.planted, phase: loco.foot.phase, contact: loco.foot.contact,
          hard: loco.foot.hard, step, slide });
        feetAt[side] = { ankle, planted, pin: foot.plant.clone() };
      }
      last = feetAt;
    }
  } catch (error) {
    if (!error.stanceFault) throw error;
    return { ...trial, stop: "Stance", tick: samples.length };
  } finally {
    runner?.rig.dispose();
  }
  const locate = scaleLinear().domain(samples.map((p) => p.t))
    .range(samples.map((p) => p.position));
  const lineups = track.filter((q) => q.t >= 0 && q.t <= samples.at(-1).t).map(({ t }) => {
    const [px, py] = locate(t), [x, y] = target(t);
    return { t, errors: [{ id, dx: px - x, dy: py - y }] };
  });
  const stride = strideWindows({ summary: { hz }, ticks: samples, lineups }, id);
  const peak = max([...samples, ...lineups], ({ errors: [p] }) => Math.hypot(p.dx, p.dy));
  const slide = max(shifts, (s) => s.slide);
  const step = max(shifts, (s) => s.step);
  const slipped = shifts.find((p) => p.slide === slide);
  return { ...trial, peak, rolling: stride.rolling.gap, observed: stride.sampled.gap, step, slide,
    tick: slide ? slipped.tick : null, side: slide ? slipped.side : null };
}

export function steadyApproach(rows, id) {
  const choices = [];
  for (let ticks = 180; ticks <= 360; ticks++) {
    const pair = rows.filter((q) => q.id === id && q.ticks === ticks);
    if (pair.length !== 2 || ![120, 240].every((hz) => pair.some((r) => r.hz === hz)))
      throw Error("Missing high pass run-in for " + id);
    if (pair.every((r) => r.slide === 0 && r.peak <= .1 && r.rolling <= .5 && r.observed <= .5))
      choices.push({ ticks, step: max(pair, (r) => r.step) });
  }
  return choices.sort((a, b) => a.step - b.step);
}

// D7 and O11 can collide on individually clear approaches. Compare the
// same final facing requests on the two approaches that reach the turn.
async function checkTurns(legs) {
  const layer = await runningLayer(legs ? "watchBody" : play.catchRun);
  const name = legs ? "approach-watch" : "approach-turn";
  const mark = supportCase(7), cutter = supportCase(11);
  const dark = legs ? [mark.prior] : [204, 205];
  const light = legs ? [cutter.prior] : [200, 201];
  const angles = [null, -160, -150, -145, -140, -135, -130, -125, -120, -115, -110, -105, -100, -95, -90];
  const rows = [], clock = [];
  for (const hz of [120, 240]) {
    const entries = [];
    for (const ticks of light) {
      const c = chaseSupport(cutter, ticks, hz, layer, null, clock);
      if (c.slide !== 0 || c.peak > .1 || c.observed > .5 || c.rolling > .5)
        throw Error("O11 loses support or leaves the line before the contest");
    }
    for (const ticks of dark) for (const turn of angles) {
      const [order] = turnRunner([mark.order], 7, turn);
      const pose = [];
      const trial = chaseSupport({ ...mark, order }, ticks, hz, layer, null, pose);
      clock.push(...pose.map((q) => ({ ...q, turn })));
      if (trial.slide === 0 && trial.peak <= .1 && trial.rolling <= .5 && trial.observed <= .5)
        entries.push({ ...trial, turn, faces: order.faces });
      else rows.push({ ...trial, turn, status: trial.stop ?? (trial.slide ? "support" : "track") });
    }
    const screened = surfaceRoom([mark.order, cutter.order], [entries, light], hz,
      (p, choice) => p.id === 7 ? choice : { ticks: choice }, layer);
    for (const { approach: [{ faces, ...entry }, start], through, status } of screened)
      rows.push({ ...entry, cutter: start, through, status });
    console.log(hz, entries.length, screened.filter((r) => r.through > 1.425).length);
  }
  writeFileSync("reports/" + name + ".csv", csvFormat(rows) + "\n");
  writeFileSync("reports/" + name + "-poses.csv", csvFormat(clock) + "\n");
}

if (import.meta.main && ["--turn", "--watch"].includes(process.argv[2])) {
  await checkTurns(process.argv[2] === "--watch");
} else if (import.meta.main && process.argv[2] === "--pair") {
  const layer = await runningLayer(play.catchRun);
  const rows = sweepTable("reports/approach-plants.csv");
  const pair = [7, 11].map((id) => supportCase(id).order);
  const entries = pair.map((p) => steadyApproach(rows, p.id).map((q) => q.ticks));
  const review = [];
  for (const hz of [120, 240]) {
    const screened = surfaceRoom(pair, entries, hz, null, layer);
    for (const { approach: [defender, cutter], through, status } of screened)
      review.push({ hz, defender, cutter, through, status });
    console.log(hz, screened.length, screened.filter((r) => r.through > 1.425).length);
  }
  writeFileSync("reports/approach-duel.csv", csvFormat(review) + "\n");
} else if (import.meta.main) {
  const layer = await runningLayer(play.catchRun);
  const rows = [], trace = [];
  for (const id of [6, 4, 7, 11]) {
    const entry = supportCase(id);
    for (let ticks = 180; ticks <= 360; ticks++) {
      for (const hz of [120, 240])
        rows.push(chaseSupport(entry, ticks, hz, layer, ticks === entry.prior ? trace : null));
      if (ticks % 30 === 0) console.log(id, ticks, rows.length);
    }
  }
  writeFileSync("reports/approach-plants.csv", csvFormat(rows) + "\n");
  writeFileSync("reports/approach-slips.csv", csvFormat(trace.filter((r) => r.slide > 0)) + "\n");
}
