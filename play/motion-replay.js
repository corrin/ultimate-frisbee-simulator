import { group } from "d3";
import { touchesGrass } from "./disc-volume.js";
import { DiscRuntime } from "../upstream/disc/src/sim/DiscRuntime.ts";
import { standing } from "./disc.js";
import {
  continuation,
  openingLineup,
  scriptSlice,
  sliceState,
  reviewStart,
} from "./motion.js";
import { approachLength, positionFrame } from "./approach-vector.js";
import { cameraStart, cameraFrame, compareD10, d10Approach } from "./d10.js";
import { executeSlice } from "./execute-slice.js";
import { launchPass } from "./handoff.js";
import { observeThrows, aimedPass } from "./possession-pass.js";
import { requestPivot, observePivot, pivotReview } from "./handler-pivot.js";
import windows from "../examples/possession-windows.json" with { type: "json" };

export const passWindow = (clip) => windows.find((w) => w.clip === clip);

// Each pass is conditional on the mock possession. A miss cannot give the
// next thrower the disc. Stop showing the arc at the first reach or ground.
function passTrace(trace, attempt, target, type, end) {
  const { frame, thrower, blocked } = attempt;
  if (blocked) return { ...attempt, path: [] };
  const pos = trace.grips.get(frame);
  const normal = trace.normals.get(frame);
  const request = aimedPass(pos.clone(), target, type);
  const disc = new DiscRuntime();
  const handoff = launchPass(disc, request, { id: thrower, pos, normal }, true);
  const ticks = 0.1 / standing.dt;
  const launch = frame * ticks;
  const handler = trace.samples[launch].find((p) => p.id === thrower);
  const path = [];
  let event;
  for (let i = launch; i <= end * ticks; i++) {
    if (i > launch) disc.step(standing.dt);
    const { pos } = disc.state;
    const point = {
      x: pos.x,
      y: pos.z,
      height: pos.y,
      ground: touchesGrass(disc.state),
    };
    const reach = standing.firstReach(
      trace.samples[i],
      point,
      handler,
      disc.sinceRelease,
    );
    if (reach) event = { ...reach, ...point, t: i * standing.dt };
    if (i % ticks === 0 || reach) path.push({ ...point, t: i * standing.dt });
    if (reach) break;
  }
  return { ...attempt, type, request, handoff, path, event };
}

// The source supplies the mock script and the independent scoring rows.
// Only the script goes to executeSlice. The UFA pass tags run at 10 Hz.
export function motionReplay(
  frames,
  { clip, first, last, start, script, throws, pivot, hz = 10 },
  cameraSites,
) {
  const scrimmage = typeof clip === "string" && /^\d+_\d+_\d+$/.test(clip);
  if (
    hz !== (scrimmage ? 15 : 10) ||
    (scrimmage &&
      (script !== "coast" ||
        cameraStart(start) ||
        ["five", "seven"].includes(start))) ||
    (!["history", "restart", "stride3", "stride45", "rest"].includes(start) &&
      !cameraStart(start) &&
      !approachLength(start)) ||
    (cameraStart(start) && script !== "coast") ||
    (script === "coast" && (start === "history" || throws !== "tags")) ||
    !Number.isInteger(first) ||
    !Number.isInteger(last) ||
    last >= frames.length ||
    first < 0 ||
    first > last
  )
    throw Error("Invalid motion window");
  const origin = start === "history" ? 0 : first;
  const opening = ["history", "restart"].includes(start) ? "stride" : start;
  const fixture = passWindow(clip);
  const orders = [];
  if (throws !== "tags") {
    if (
      !["forehand", "backhand"].includes(throws) ||
      !fixture ||
      start !== "history"
    )
      throw Error("Pass hypotheses require the recorded lead-in");
    for (const p of fixture.passes) {
      const at = p.release[1];
      if (at > last) break;
      const { x, y } = frames[p.tag].players.find((q) => q.id === p.receiver);
      orders.push({
        at,
        type: throws,
        target: { x: Math.round(x * 2) / 2, y: Math.round(y * 2) / 2 },
      });
    }
  }
  const capFromHistory = start === "cameraHistory";
  const request = cameraStart(start)
    ? cameraFrame(
        capFromHistory ? positionFrame(frames, first) : frames[first],
        start,
        d10Approach(clip, first, cameraSites),
      )
    : undefined;
  const plan = request
    ? {
        ...openingLineup(request, capFromHistory ? "stride3" : "stride"),
        origin,
        end: last,
        events: [],
        keepRunning: true,
      }
    : script === "coast"
      ? continuation(frames, origin, last, opening, hz)
      : scriptSlice(
          frames,
          origin,
          last,
          script,
          orders.map((o) => o.at),
          opening,
        );
  if (pivot && (clip !== 5 || start !== "history" || throws === "tags"))
    throw Error("The O6 pivot requires the clip 5 opening and a throw");
  const trace = pivot
    ? observePivot(throws)
    : orders.length
      ? observeThrows()
      : undefined;
  if (pivot) requestPivot(plan, pivot);
  const states = [];
  const startState = pivot
    ? {
        ...plan.start,
        preparation: { ...plan.start.preparation, onStride: trace.onStride },
      }
    : plan.start;
  const { attempts, contact, shifts } = executeSlice(
    { ...plan, start: startState },
    {
      observe: trace?.observe,
      releaseSupport: trace?.releaseSupport,
      record(team, i) {
        if (i >= first) states.push(...sliceState(team, frames, i, hz));
      },
    },
  );
  if (pivot) {
    for (const state of states)
      if (state.id === 6 && state.frame <= fixture.passes[0].release[1])
        Object.assign(state, pivotReview(trace, state.frame));
  }
  reviewStart(states, frames, plan, capFromHistory ? "positions" : opening);
  compareD10(
    states,
    clip,
    request && {
      ...request,
      samples: start === "cameraPosition" ? 1 : 5,
      capFromHistory,
    },
    cameraSites,
  );
  const passes = attempts.map((attempt, i) =>
    passTrace(
      trace,
      attempt,
      orders[i].target,
      orders[i].type,
      Math.min(last, fixture.passes[i].tag),
    ),
  );
  return {
    plan,
    orders,
    passes,
    contact,
    shifts,
    states,
    samples: group(states, (s) => s.frame),
  };
}
