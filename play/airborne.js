import { max, mean, min, quantile } from "d3";
import { positionFrame } from "./approach-vector.js";
import { measuredFlight } from "./observed-flight.js";
import { trackRead } from "./read-score.js";

export const airPlans = ["coast", "follow", "left", "right"];

// Tracking velocities straddle a later exposure. Only positions through
// the requested instant can supply the run-up for an airborne start.
export function airborneRequest(approach) {
  if (approach.length !== 3)
    throw Error("Need three positions for every runner");
  return positionFrame(approach, 2);
}

export function laterMarks(start, check) {
  if (start.clip !== check.clip || start.pass !== check.pass)
    throw Error("Wrong UFA flight");
  const threshold = check.from[start.frame];
  const later = check.pairs
    .filter((p) => p.video >= threshold)
    .map((p) => ({ ...p, t: p.t - start.frame / 10 }));
  if (
    !later.length ||
    later[0].video !== threshold ||
    threshold <= start.through ||
    !later.every(
      (p, i) =>
        p.t > 0 &&
        (!i || p.t > later[i - 1].t) &&
        [p.x, p.y, p.height].every(Number.isFinite),
    )
  )
    throw Error("Invalid later exposures");
  return later;
}

// This is a separate free-flight test. A stop in live play still ends
// all physical conclusions about that roster.
export function airForecast(disc, marks, dt) {
  const { ground, samples } = measuredFlight(
    disc,
    marks.map((p) => p.t),
    dt,
  );
  const count = samples.filter(Boolean).length;
  const misses = samples
    .slice(0, count)
    .map(([x, h, y], i) =>
      Math.hypot(x - marks[i].x, y - marks[i].y, h - marks[i].height),
    );
  return {
    cameraPairs: marks.length,
    cameraThrough: count,
    cameraGround: ground ?? undefined,
    cameraRMS:
      ground == null ? Math.sqrt(mean(misses, (d) => d * d)) : undefined,
    cameraLast: ground == null ? misses.at(-1) : undefined,
  };
}

function nearestOpponent(players, p) {
  return min(players, (q) =>
    q.team === p.team ? undefined : Math.hypot(q.x - p.x, q.y - p.y),
  );
}

export function airReview(result, recording, request, receiver) {
  const { history, decisions, contact, shift, ground, touch } = result;
  const { rows } = trackRead(result, recording, nearestOpponent);
  const runners = history[0].players.map((p) => {
    const r = request.players.find((q) => q.id === p.id);
    const source = recording[0].players.find((q) => q.id === p.id);
    const next = rows.find((q) => q.id === p.id && q.t === 0.1);
    return {
      id: p.id,
      team: p.team,
      x: p.x,
      y: p.y,
      vx: p.vx,
      vy: p.vy,
      requestedVx: r.vx,
      requestedVy: r.vy,
      startOffset: Math.hypot(p.x - r.x, p.y - r.y),
      speedMiss: Math.hypot(p.vx - r.vx, p.vy - r.vy),
      trackVx: source.vx,
      trackVy: source.vy,
      exportDiff: Math.hypot(p.vx - source.vx, p.vy - source.vy),
      nextStep: next?.positionError,
    };
  });
  const maxMiss = max(runners, (r) => r.speedMiss);
  const maxOffset = max(runners, (r) => r.startOffset);
  const matchedRequest = maxMiss <= 0.01 && maxOffset <= 0.01;
  const status = contact
    ? "contact"
    : shift
      ? (shift.kind === "Joint turn needs review" ? "joint" :
        ["Hands intersect", "Wrist outside catch range"].includes(shift.kind) ? "hands" : "support")
      : ground != null
        ? "ground"
        : touch
          ? "touch review"
          : "clear";
  const live = rows.filter((p) => p.t > 0);
  const run = live.filter((p) => p.id === receiver);
  const actions = decisions.filter((p) => p.id === receiver);
  const last = run.at(-1);
  return {
    runners,
    rows,
    metrics: {
      status,
      matchedRequest,
      maxMiss,
      maxOffset,
      meanMiss: mean(runners, (p) => p.speedMiss),
      through: rows.at(-1)?.t,
      stopped: history.at(-1).t,
      contact: contact?.ids.join(" "),
      reason: contact?.kind ?? shift?.kind ?? (shift ? "Foot shift" : undefined),
      support: shift?.id,
      cutChange: shift?.delta,
      supportSide: shift?.side,
      joint: shift?.joint,
      stepAngle: shift?.angle,
      supportSlip: shift?.kind === "Planted foot moved" ? shift.gap : undefined,
      touched: touch?.ids.join(" "),
      seen: decisions.filter((d) => d.visual.disc).length,
      pursue: decisions.filter((d) => d.action.move === "pursue").length,
      reach: decisions.filter((d) => d.action.reach).length,
      receiverSight: actions.find((d) => d.visual.disc)?.delivered,
      receiverMove: actions.find((d) => d.action.move === "pursue")?.delivered,
      receiverReach: actions.find((d) => d.action.reach)?.delivered,
      nextStep: mean(runners, (p) => p.nextStep),
      path: mean(live, (p) => p.positionError),
      p95: quantile(live, 0.95, (p) => p.positionError),
      gapError: mean(live, (p) => Math.abs(p.gap - p.referenceGap)),
      receiverPath: mean(run, (p) => p.positionError),
      receiverEnd: last?.positionError,
      gap: last?.gap,
      observedGap: last?.referenceGap,
    },
  };
}
