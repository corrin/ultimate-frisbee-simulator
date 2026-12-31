import { createInterface } from "node:readline";
import { autoType, csvFormat, csvParse, max, mean } from "d3";
import { readFileSync, writeFileSync } from "node:fs";
import { MathUtils, Vector3 } from "three";
import { DiscRuntime } from "../upstream/disc/src/sim/DiscRuntime.ts";
import { launchPass } from "./handoff.js";
import { airborneDisc, passExposures } from "./observed-flight.js";
import { throwRequest, fittedLaunch } from "./throw-order.js";
import { mountedInterval, swingTimes } from "./check-hand-exit.js";
import { pivotFits, pivotOrders } from "./check-pivot-throws.js";
import { observations } from "./check-windup.js";
import { comparison } from "./check-whole.js";
import { referencePivot } from "./rehearse.js";
import { throwCues } from "./throw-motion.js";
import pivot from "../examples/pivot-approach.json" with { type: "json" };

const evidence = observations(pivot, comparison(pivot).check);
const vector = (a) => new Vector3().fromArray(a);

// Keep the hand's measured position and plane. The engine's launch speed
// and spin are requests whose agreement with the arm must be audited.
export function releaseState(order, held, mode = "command") {
  const { position, normal, velocity, spin, tumble } = held;
  const request = throwRequest(order);
  if (mode === "mounted") {
    const state = airborneDisc(held);
    const handSpeed = state.vel.length();
    return { state, details: {
      plane: "held", normalChange: 0, handSpeed, exitSpeed: handSpeed, velocityChange: 0,
      spin: state.spin, spinChange: state.spin - spin, tumble, position, normal,
    } };
  }
  if (mode !== "command") throw Error("Unknown release comparison");
  const runtime = new DiscRuntime();
  const grip = { id: pivot.holder, pos: vector(position), normal: vector(normal), velocity: vector(velocity) };
  const handoff = launchPass(runtime, { ...request, from: grip.pos }, grip, true);
  const { state } = runtime;
  return { state, details: { ...handoff, spinChange: state.omega.z - spin, tumble, position, normal } };
}

export function fromGrip(order, held, hz, delay, mode = "command") {
  const { state, details } = releaseState(order, held, mode);
  const offsets = [], misses = [];
  const { ground } = passExposures(state, evidence.map((e) => e.t - delay / 120), 1 / hz,
    (d, landed) => {
      const { target, depth } = evidence[offsets.length];
      const closest = depth ? target : target.closestPointToPoint(d.pos, new Vector3());
      const error = d.pos.clone().sub(closest);
      offsets.push(error.toArray());
      if (!landed) misses.push(error.length());
    });
  const valid = misses.length === evidence.length;
  return {
    ...details, gripReview: held.gripReview,
    ground: ground ?? null, seen: misses.length, expected: evidence.length,
    first: misses[0], peak: valid ? max(misses) : null,
    rms: valid ? Math.sqrt(mean(misses, (m) => m * m)) : null,
    offsets,
  };
}

export async function swingRun({ order, face, tilt, delay, cue, hz }, plan = pivot, isolate = true) {
  if (![120, 240].includes(hz) || !swingTimes(plan, 120).includes(delay) ||
      !swingTimes(plan, 120).includes(cue) || delay < cue - 8 || order.hand !== "R")
    throw Error("O10 must release inside the camera bracket after starting the swing");
  const middle = hz * plan.lead / 10;
  const throughTick = middle + delay * hz / 120;
  const cues = throwCues({ ...order, tilt, face }, 1 / hz, middle + cue * hz / 120);
  const run = await referencePivot(pivotOrders(plan), plan.holder, cues, { hz, throughTick, isolate });
  const previous = run.history.at(-2), release = run.history.at(-1);
  if (run.contact || run.shift || run.touch || run.ground !== undefined ||
      release.supportIssue || run.history.length !== throughTick + 1)
    return { blocked: release.blocked ?? run.contact?.kind ?? run.shift?.kind ?? "Disputed pivot" };
  const hand = mountedInterval(previous, release);
  return { history: run.history, held: {
    ...hand, gripReview: release.gripFault?.kind, normal: release.normal, spin: hand.omega[2], tumble: Math.hypot(...hand.omega.slice(0, 2)),
  } };
}

export async function armTrial(command, plan = pivot, isolate = true) {
  const swing = await swingRun(command, plan, isolate);
  if (swing.blocked) return swing;
  return fromGrip(command.order, swing.held, command.hz, command.delay, command.mode);
}

function screen() {
  const records = csvParse(readFileSync("reports/pivot-exit.csv", "utf8"), autoType);
  const orders = pivotFits(pivot).map((fit) => fittedLaunch(fit).order);
  const rows = [];
  for (const r of records) {
    const delay = r.delay * 120 / r.hz;
    if (r.blocked || !Number.isInteger(delay)) continue;
    const order = orders.find((o) => o.type === r.type);
    const { offsets, position, normal, ...result } = fromGrip(order, {
      gripReview: r.gripReview, position: [r.x, r.height, r.y], normal: [r.nx, r.up, r.ny],
      velocity: [r.vx, r.vertical, r.vy], spin: r.spin, tumble: r.tumble,
    }, r.hz, delay);
    rows.push({
      hz: r.hz, delay, cue: 0, face: order.heading + MathUtils.degToRad(r.faceTurn),
      tilt: r.tilt, ...order, ...result, spin: order.spin, releaseSpin: result.spin,
    });
  }
  writeFileSync("reports/grip-screen.csv", csvFormat(rows) + "\n");
}

if (import.meta.main) {
  if (process.argv.includes("--screen")) screen();
  else for await (const line of createInterface({ input: process.stdin }))
    console.log(JSON.stringify(await armTrial(JSON.parse(line))));
}
