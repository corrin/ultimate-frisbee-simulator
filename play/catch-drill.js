import { Vector3 } from "three";
import { clapOrder, clapSignal, receivingPlane, plateNormal } from "./receive-orders.js";
import registered from "../examples/registered.json" with { type: "json" };
import { cutApproach } from "./motion.js";
import { measuredFlight } from "./observed-flight.js";
import { readPass } from "./read-pass.js";
import { openingFlight } from "./throw-order.js";

// Move the receiving station along the same O10 pass. A positive offset
// sends the disc towards the receiver's left. Only the coach knows the arc.
export const stations = {
  middle: { t: 0.8, side: 0 },
  high: { t: 0.4, side: 0 },
  low: { t: 1, side: 0 },
  left: { t: 0.8, side: 0.8 },
  right: { t: 0.8, side: -0.8 },
  wide: { t: 0.8, side: 1.6 },
};

const pass = registered.find((p) => p.clip === 5 && p.number === 2);

export function receivingStation(name, id = 9) {
  if (!Object.hasOwn(stations, name) || !Number.isInteger(id) || id < 1 || id > 14)
    throw Error("Unknown receiving station");
  const { t, side } = stations[name];
  const flight = openingFlight(pass);
  const dt = 1 / 120;
  const { samples: [before, at] } = measuredFlight(flight, [t - dt, t], dt);
  if (!at) throw Error("The disc landed before the station");
  const goal = new Vector3().fromArray(at);
  const velocity = goal.clone().sub(new Vector3().fromArray(before)).divideScalar(dt);
  const forward = velocity.clone().setY(0).normalize().negate();
  const left = new Vector3(forward.z, 0, -forward.x);
  const origin = goal.clone().addScaledVector(forward, -0.4).addScaledVector(left, -side);
  const face = [forward.x, forward.z];
  const player = { id, team: 0, x: origin.x, y: origin.z, vx: 0, vy: 0, approachFace: face };
  return {
    source: { clip: pass.clip, pass: pass.number, frame: pass.frame },
    flight, player, face, reach: goal.toArray(), incoming: velocity.toArray(), at: t, side,
    reachAt: t - 0.25, plane: receivingPlane(at, velocity), plate: plateNormal(at),
  };
}

export function receiveAt(station, hz, {
  kind, target, grip, clap = target || grip ? undefined : clapOrder,
  inspectSurfaces = false, inspectHands = true, bake = true, review,
} = {}) {
  if (![120, 240].includes(hz)) throw Error("Unknown catch clock");
  const { player, flight, face, reach, reachAt, incoming, at } = station;
  const { id } = player;
  if (clap && (!Number.isFinite(clap.lead) || clap.lead < 0 || clap.lead > at - reachAt))
    throw Error("Clap cue outside the reach");
  const miss = target === "close" ? id === 6 && station.at === stations.low.t && station.side === 0 :
    id === 9 && ["centre", "open"].includes(target);
  if (target !== undefined && (!miss || kind !== undefined || grip !== undefined))
    throw Error("Unsupported hand regression");
  if (review && (id !== 9 || kind || target || grip)) throw Error("Only the automatic O9 drill has a moving rim review");
  const pass = readPass({ start: cutApproach(player, 180), flight }, {
    dt: 1 / hz, duration: at + 0.15, inspectJump: true, inspectHands, inspectBody: true, bake,
    ...(review && { trial: { station: true, individual: false, rim: true, review } }),
    ...(inspectSurfaces && { inspectSurfaces: [id], finalSurfaceOnly: true }),
    cuts: () => new Map([[id, { aim: [0, 0], face }]]),
    receive: (tick) => tick >= Math.round(reachAt * hz) ?
      { id, reach, incoming, kind, target, grip,
        ...(clap && { clap: clapSignal(tick >= Math.round((at - clap.lead) * hz), clap) }),
        ...((!target || target === "close") && { plane: station.plane, plate: station.plate }) } : undefined,
  });
  return target ? pass.then((run) => ({ ...run, failureCase: target })) : pass;
}

export function attemptedCatch(station, hz, run) {
  const { id } = station.player;
  const order = run.jumps.find(([q]) => q.technique)?.[0];
  const dt = 1 / hz;
  const end = run.history.at(-1);
  if (run.failureCase || !order || order.id !== id || order.t !== Math.round(station.reachAt * hz) * dt ||
      run.decisions.length || run.contact || run.shift || run.ground != null ||
      end.t !== (run.history.length - 1) * dt)
    throw Error("Incomplete receiving drill for " + id + " at " + hz + " Hz, " +
      JSON.stringify(run.shift ?? run.contact ?? run.ground ?? "missing cue"));
  const wrists = run.jumps.map(([q]) => q.wristGap);
  const spacing = run.jumps.map(([q]) => q.handGap).filter(Number.isFinite);
  if (spacing.length !== run.history.length - 1 - Math.round(order.t * hz) || !spacing.length ||
      Math.min(...spacing) <= 0)
    throw Error("Unresolved contact between the receiver's hands");
  const steps = run.jumps.slice(Math.round(order.t * hz)).map(([q]) => q.palms);
  const travel = steps.slice(1).flatMap((pair, i) => pair.map((p, j) =>
    new Vector3(...p.middle).distanceTo(new Vector3(...steps[i][j].middle))));
  const bends = steps.flat().map((p) => p.bend);
  if (![...travel, ...bends].every(Number.isFinite)) throw Error("Missing catch hand measurements");
  return { id, hz, aim: station.at, side: station.side, height: station.reach[1], cue: order.t,
    technique: order.technique, hands: order.hands, t: end.t, warning: !!run.touch,
    wrist: Math.min(...wrists), handGap: Math.min(...spacing),
    bendL: steps.at(-1)[0].bend, bendR: steps.at(-1)[1].bend,
    peakBend: Math.max(...bends), peakTipStep: Math.max(...travel), tick: run.history.length - 1 };
}
