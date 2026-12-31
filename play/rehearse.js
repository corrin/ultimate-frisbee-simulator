import { openPass, openPossession, readPass, traceCutReference } from "./read-pass.js";
import { clapSignal } from "./receive-orders.js";
import { defensiveForce, requestTime } from "./cut-orders.js";
import { cutApproach } from "./motion.js";
import { openingFlight } from "./throw-order.js";

// One simulated clock covers the entire throw. The mock coach sees the
// recording offline. At a tick only the current cut reaches the runner.
function runPlay({ orders, flight, launch, reception, catchRun }, {
  hz = 120, bake = false, inspectJump, inspectSurfaces, inspectBody, finalSurfaceOnly, throughTick, progress,
}, alone, pivot, trial, reference = false) {
  if (![120, 240].includes(hz) || !Array.isArray(orders) || orders.length !== 14)
    throw Error("Expected 14 sets of directions and a supported physics clock");
  const count = orders[0].cuts?.length;
  const rate = orders[0].hz;
  if (!count || ![10, 20].includes(rate)) throw Error("Invalid cut clock");
  const end = throughTick ?? count * (hz / rate);
  if (!Number.isInteger(end) || end < 0 || end > count * (hz / rate))
    throw Error("Slice outside the recorded throw");
  const players = orders.map(({ id, team, start, cuts, faces, approachFace, hz: cadence }) => {
    if (
      !Number.isInteger(id) || id < 1 || id > 14 ||
      cadence !== rate || !Array.isArray(cuts) ||
      cuts.length !== count ||
      (faces !== undefined && (!Array.isArray(faces) || faces.length !== count ||
        faces.some((f) => f !== null && (!Array.isArray(f) || f.length !== 2 ||
          !f.every(Number.isFinite) || !Math.hypot(...f))))) ||
      !Array.isArray(start) || start.length !== 4 || !start.every(Number.isFinite) ||
      cuts.some((v) => !Array.isArray(v) || v.length !== 2 || !v.every(Number.isFinite))
    )
      throw Error("Incomplete pass orders");
    const [x, y, vx, vy] = start;
    return { id, team, x, y, vx, vy, approachFace };
  });
  const opening = pivot ? openPossession(players, pivot.id) :
    openPass({ players }, openingFlight({ launch, flight }));
  const { start } = opening;
  for (const { id, team, runInTicks, force } of orders) {
    if (force !== undefined) {
      start.preparation.forces ??= new Map();
      start.preparation.forces.set(id, defensiveForce(team, force));
    }
    if (runInTicks === undefined) continue;
    const approach = cutApproach(players.find((p) => p.id === id), runInTicks);
    const index = start.players.findIndex((p) => p.id === id);
    start.players[index] = approach.players[0];
    start.preparation.orders[index] = approach.preparation.orders[0];
    start.preparation.playerTicks ??= {};
    start.preparation.playerTicks[id] = runInTicks;
  }
  const selected = (p) => !alone || p.id === (pivot ?? reception).id;
  if (alone) start.players = start.players.filter(selected);
  if (reception) {
    const { id, turnAt, reachAt, jumpAt, face, reach, incoming, kind, plane, plate } = reception;
    const vector = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);
    const requests = jumpAt === undefined ? [turnAt, reachAt] : [turnAt, reachAt, jumpAt];
    if (reception.closeAt !== undefined && (!requestTime(reception.closeAt, count / rate) ||
        reception.closeAt < reachAt))
      throw Error("Clap cue outside the reach");
    if (reception.target !== undefined || ![undefined, "edges", "paired", "parallel"].includes(reception.grip) || !players.some((p) => p.id === id) ||
      ![undefined, "pancake", "rim", "sky", "scoop", "trail"].includes(kind) ||
      !requests.every((s) => requestTime(s, count / rate)) ||
      (face && !vector(face, 2)) || !vector(reach, 3) || !vector(incoming, 3) ||
      [plane, plate].some((n) => n !== undefined && (!vector(n, 3) || !(n[1] > 0) ||
        !(Math.abs(Math.hypot(...n) ** 2 - 1) < 1e-6) || !Math.hypot(...incoming))))
      throw Error("Invalid reception attempt");
  }
  const simulate = reference && (!catchRun || alone) ? traceCutReference : readPass;
  return simulate(opening, {
    dt: 1 / hz,
    catchRun,
    trial,
    duration: end / hz,
    progress,
    bake,
    inspectSurfaces,
    inspectJump,
    finalSurfaceOnly,
    inspectBody,
    windup: pivot?.request,
    cuts(tick) {
      const due = Math.floor(tick / (hz / rate));
      return new Map(orders.filter(selected)
        .map(({ id, cuts, faces }) => [id, { aim: cuts[due], face: faces?.[due] }]));
    },
    receive: reception && ((tick) => ({
      id: reception.id,
      jump: reception.jumpAt !== undefined && tick === Math.round(reception.jumpAt * hz),
      face: tick >= Math.round(reception.turnAt * hz) ? reception.face : undefined,
      ...(tick >= Math.round(reception.reachAt * hz) &&
        { reach: reception.reach, incoming: reception.incoming, kind: reception.kind, plane: reception.plane,
          plate: reception.plate, grip: reception.grip ?? (catchRun ? undefined : "edges"),
          ...(catchRun && reception.grip === undefined && reception.closeAt !== undefined &&
            { clap: clapSignal(tick >= Math.round(reception.closeAt * hz)) }) }),
    })),
  });
}

export function rehearse(plan, options = {}) {
  return runPlay({ ...plan, catchRun: plan.catchRun ?? "gather" }, options, false);
}

export function referencePass(plan, options = {}) {
  return runPlay(plan, options, false, null, null, true);
}

// This experiment compares two contact screens on the same airborne play.
// The ordinary rehearsal never accepts a replacement for its contact rules.
export function compareStrides(plan, {
  hz, inspectBody, inspectJump, bake, throughTick, progress, inspectSurfaces, finalSurfaceOnly,
}, trial) {
  if (typeof trial?.review !== "function" || typeof trial.individual !== "boolean")
    throw Error("Missing moving-surface review");
  return runPlay(plan, {
    hz, inspectBody, inspectJump, bake, throughTick, progress, inspectSurfaces, finalSurfaceOnly,
  }, false, null, trial, true);
}

export function rehearsePivot(orders, id, request, options = {}) {
  if (typeof request !== "function") throw Error("Missing throw request");
  return runPlay({ orders }, options, options.isolate, { id, request });
}

export function referencePivot(orders, id, request, options = {}) {
  if (typeof request !== "function") throw Error("Missing throw request");
  return runPlay({ orders }, options, options.isolate, { id, request }, null, true);
}

export function receiverOnly(plan, options = {}) {
  if (!plan.reception) throw Error("Missing reception attempt");
  return runPlay({ ...plan, catchRun: plan.catchRun ?? "gather" }, options, true);
}

export function referenceReceiver(plan, options = {}) {
  if (!plan.reception) throw Error("Missing reception attempt");
  return runPlay(plan, options, true, null, null, true);
}
